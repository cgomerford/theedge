// src/proxy.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { isMaintenanceGated } from '@/lib/maintenance-gates';
import { ADMIN_COOKIE, adminToken } from '@/lib/admin-auth';
import { labPath, parsePlayerParam, playerPath, playerSlug } from '@/lib/player-slug';
import { lookupPlayerName } from '@/lib/player-name';
import { DEV_VIEW_COOKIE } from '@/lib/dev-view';
import { publicUrl } from '@/lib/public-url';

const MAINTENANCE_MODE = false;
const BYPASS_COOKIE = 'edge_preview_access';

// Password bypass only works in dev — never honored in production
function hasPreviewBypass(request: NextRequest): boolean {
  if ((process.env.NODE_ENV as string) === 'production') return false;
  const bypass = request.cookies.get(BYPASS_COOKIE)?.value;
  return !!bypass && bypass === process.env.MAINTENANCE_PASSWORD;
}

function maintenanceRewrite(request: NextRequest, pathname: string) {
  const url = new URL('/maintenance', request.url);
  url.searchParams.set('from', pathname);
  const response = NextResponse.rewrite(url);
  // A held-back page must never get indexed as a copy of the maintenance screen.
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  return response;
}

// The player labs: /mlb/lab/pitching-lab/<name>-<id>[/tab] (and batting-lab). The routes underneath are the existing [playerId] ones, which read the number, so:
//   a bare id (every old link and bookmark)  -> 308 to the named address, keeping the tab and any ?query, so search engines keep one address per player
//   a named address                          -> rewritten (the browser keeps the named address) to the bare-id route; a wrong or old name is redirected to the right one first
// If the name cannot be looked up in time the bare address is simply let through (it still works).
const LAB_PATH = /^\/mlb\/lab\/(pitching|batting)-lab\/([^/]+)(\/.*)?$/;
const BOT_UA = /bot|crawler|spider|slurp|scraper|curl|wget|python-requests|go-http-client|headless|bytespider|gptbot|claudebot|ccbot|ahrefs|semrush|mj12|dotbot|petalbot|amazonbot|facebookexternalhit|twitterbot|bingpreview|applebot|yandex|baidu/i;

// Sign-in wall for every lab (George, 2026-12-11: "pitching lab should be behind the sign in wall, they have to have an account to access it and all labs").
// Everything under /mlb/lab/ needs a signed-in visitor (a free account is enough; Pro gating is separate and unchanged). The explainer pages (/guide, /how-shape-is-built) stay open as the shop window.
// This is a COOKIE-PRESENCE check, not a session check: the proxy does not query the database (it runs on every lab request and prefetch, and a layout that read the session would turn the cached
// Pitching Lab overview pages dynamic, which 500s a route marked cacheable). So it is a wall for visitors, not a security boundary: a made-up edge_session cookie gets past it. The stats shown are public.
// Signed-out visitors are sent to /signup with return_to, so they land back on the page they asked for. Local dev: no "view as" cookie = let through; the DevViewSwitcher's "Signed out" shows the wall.
// API routes are outside this matcher and are not walled here.
const LAB_OPEN = /^\/mlb\/lab\/(?:.+\/)?(?:guide|how-shape-is-built)\/?$/;
function hasAccount(request: NextRequest): boolean {
  if (process.env.NODE_ENV === 'development') {
    const view = request.cookies.get(DEV_VIEW_COOKIE)?.value;
    return view ? view !== 'out' : true;
  }
  return !!request.cookies.get('edge_session')?.value;   // the session cookie set by lib/auth.ts
}
function labWall(request: NextRequest) {
  const url = publicUrl(request, '/signup');
  url.searchParams.set('source', 'lab-wall');
  url.searchParams.set('return_to', request.nextUrl.pathname + request.nextUrl.search);
  const res = NextResponse.redirect(url, 307);
  res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  res.headers.set('Cache-Control', 'private, no-store, no-cache, must-revalidate');
  res.headers.set('Vary', 'Cookie');
  return res;
}

function isValidMlbPlayerId(id: number): boolean {
  return Number.isInteger(id) && id >= 100000 && id <= 9999999;
}

function isBotRequest(request: NextRequest): boolean {
  const ua = request.headers.get('user-agent') ?? '';
  return !ua || BOT_UA.test(ua);
}

async function labPlayerRoute(request: NextRequest, m: RegExpExecArray) {
  const kind = m[1] as 'pitching' | 'batting';
  const parsed = parsePlayerParam(m[2]);
  if (!parsed || !isValidMlbPlayerId(parsed.id)) {
    return new NextResponse(null, { status: 404 });
  }
  const rest = m[3] ?? '';

  // Pitching Lab promoted its rebuilt views to canonical paths (2026-12-27).
  // Consolidate legacy /profile/* and retired tab URLs in a single 308 redirect for SEO.
  if (kind === 'pitching') {
    const retired = /^\/(?:stuff|overlay|levels|months|pitches)\/?$/i;
    let cleanRest: string | null = null;
    if (rest === '/profile' || rest === '/profile/') {
      cleanRest = '';
    } else if (rest.startsWith('/profile/')) {
      const after = rest.slice('/profile'.length);
      cleanRest = retired.test(after) ? '' : after;
    } else if (retired.test(rest)) {
      cleanRest = '';
    }
    if (cleanRest !== null) {
      const url = request.nextUrl.clone();
      let basePath = `/mlb/lab/pitching-lab/${m[2]}`;
      if (parsed.slug === null && !isBotRequest(request)) {
        const name = await lookupPlayerName(parsed.id);
        if (name) basePath = labPath('pitching', parsed.id, name);
      }
      url.pathname = `${basePath}${cleanRest}`;
      return NextResponse.redirect(url, 308);
    }
  }

  // Already has a named slug (/mlb/lab/pitching-lab/tarik-skubal-669373): rewrite directly without
  // blocking on an external MLB Stats API lookup on every cold edge/serverless isolate.
  if (parsed.slug !== null) {
    const url = request.nextUrl.clone();
    url.pathname = `/mlb/lab/${kind}-lab/${parsed.id}${rest}`;
    return NextResponse.rewrite(url);
  }
  // Never hit external statsapi.mlb.com from proxy on bot traffic; let the cached page handle it.
  if (isBotRequest(request)) return NextResponse.next();
  const name = await lookupPlayerName(parsed.id);
  if (name) {
    const url = request.nextUrl.clone();
    url.pathname = `${labPath(kind, parsed.id, name)}${rest}`;
    return NextResponse.redirect(url, 308);
  }
  return NextResponse.next();
}

// A bare numeric player address (/mlb/players/592450) -> 308 to the named one (/mlb/players/aaron-judge-592450), keeping any ?query. The player page is cached (it reads no cookies or search params), and inside a cached
// page a redirect goes out as a 200 with a meta refresh, not an HTTP 308, so the permanent redirect for the old bare address lives here. The matcher below only lets all-digit addresses through to this function.
// If the name cannot be looked up in time, the page still works (it redirects itself with a meta refresh).
const PLAYER_BARE = /^\/mlb\/players\/(\d+)\/?$/;

async function barePlayerRoute(request: NextRequest, id: number) {
  if (!isValidMlbPlayerId(id)) {
    return new NextResponse(null, { status: 404 });
  }
  // Never hit external statsapi.mlb.com from proxy on bot traffic.
  if (isBotRequest(request)) return NextResponse.next();
  const name = await lookupPlayerName(id);
  if (!name) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = playerPath(id, name);
  return NextResponse.redirect(url, 308);
}

export async function proxy(request: NextRequest) {
  // Reject direct-to-Google-Cloud requests that bypass Cloudflare
  if (
    process.env.NODE_ENV === 'production' &&
    !request.headers.get('cf-ray')
  ) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  const { pathname } = request.nextUrl;

  // --- Admin basic-auth guard (dev-only per George; scoped to /admin only) ---
  if (pathname.startsWith('/admin')) {
    const user = process.env.ADMIN_USER;
    const pass = process.env.ADMIN_PASSWORD;

    if (!user || !pass) {
      return new NextResponse(
        'Admin auth is not configured (set ADMIN_USER / ADMIN_PASSWORD).',
        { status: 500 }
      );
    }

    const header = request.headers.get('authorization');
    if (header) {
      const [scheme, encoded] = header.split(' ');
      if (scheme === 'Basic' && encoded) {
        const [u, p] = atob(encoded).split(':');
        if (u === user && p === pass) {
          // Remember the sign-in for the admin's own API routes (the matcher below does not cover /api, so they check this cookie themselves).
          const res = NextResponse.next();
          res.cookies.set(ADMIN_COOKIE, await adminToken(user, pass), { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/' });
          return res;
        }
      }
    }

    return new NextResponse('Authentication required.', {
      status: 401,
      headers: { 'WWW-Authenticate': 'Basic realm="x9Lab Admin", charset="UTF-8"' },
    });
  }

  if (pathname.startsWith('/mlb/lab/') && !LAB_OPEN.test(pathname) && !hasAccount(request)) return labWall(request);

  const bare = PLAYER_BARE.exec(pathname);
  if (bare) return barePlayerRoute(request, Number(bare[1]));

  // --- Section gates: specific sections held behind the maintenance page ---
  // (list lives in lib/maintenance-gates.ts; the rest of the site stays live)
  if (!MAINTENANCE_MODE) {
    if (!isMaintenanceGated(pathname)) {
      const lab = LAB_PATH.exec(pathname);
      return lab ? labPlayerRoute(request, lab) : NextResponse.next();
    }
    if (hasPreviewBypass(request)) return NextResponse.next();
    return maintenanceRewrite(request, pathname);
  }

  // --- Maintenance takeover (everything else, except home/maintenance/auth) ---

  if (
    pathname === '/' ||
    pathname === '/maintenance' ||
    pathname.startsWith('/api/maintenance-auth')
  ) {
    return NextResponse.next();
  }

  if (hasPreviewBypass(request)) return NextResponse.next();

  return maintenanceRewrite(request, pathname);
}

// The proxy only does real work for /admin (basic auth) and the maintenance-gated sections; every other path just continued, yet ran this
// function on ~87% of requests (every page view, navigation and prefetch). So the matcher lists only those paths.
// Must mirror MAINTENANCE_GATED_PREFIXES plus /admin, the two player labs (named addresses, see labPlayerRoute above) and all-digit /mlb/players/<id> addresses (barePlayerRoute above); src/lib/proxy-matcher.test.ts fails if they drift. If you add a gated prefix, add '<prefix>/:path*' here too.
// If MAINTENANCE_MODE is ever set to true, restore the broad matcher:
//   '/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|.*\\..*).*)'
// (':path*' matches zero or more segments, so '/admin' and '/nhl' themselves are covered.)
export const config = {
  matcher: ['/admin/:path*', '/nhl/:path*', '/preview/nhl/:path*', '/mlb/lab/:path*', '/mlb/players/:id(\\d+)'],
};
