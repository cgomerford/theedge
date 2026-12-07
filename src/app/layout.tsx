import type { Metadata, Viewport } from "next";
import { Red_Hat_Display } from 'next/font/google';
import "./globals.css";
import GoogleAnalytics from "@/components/GoogleAnalytics";
import HeadshotFallback from "@/components/HeadshotFallback";
import CookieConsent from "@/components/CookieConsent";
import SiteFooter from '@/components/SiteFooter'
import DevViewSwitcher from '@/components/dev/DevViewSwitcher'
import SignupModal from '@/components/signup/SignupModal'
import ReferralCapture from '@/components/ReferralCapture'
import { SiteSchema } from '@/components/StructuredData'
import { SITE_NAME, SITE_URL } from '@/lib/site'



// ONE FONT, SITEWIDE: Red Hat. Nothing else is loaded (see CLAUDE.md §6). Old --font-* variables are aliased
// to Red Hat in globals.css so legacy references can't bring another face back.
//
// The site's actual brand typeface is Effra (licensed Monotype/Dalton Maag
// — not on Google Fonts). Red Hat is the free stand-in, chosen for shape
// similarity — this used to be loaded via a per-page <style>/@import
// scoped to just the homepage; promoted here to next/font so every page
// gets it with no extra network round-trip and no FOUC, and so it can
// become the sitewide default (--font-sans in globals.css) instead of
// Inter.
const redhat = Red_Hat_Display({
  subsets: ['latin'],
  variable: '--font-redhat',
  display: 'swap',
})



export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#FAF8F3',
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'x9Lab: Baseball Analytics, MLB Statcast & Pitch Shape Labs', template: `%s · ${SITE_NAME}` },
  description: 'Baseball analytics across five pro levels: pitch shape, strike-zone heatmaps, xwOBA, and 30 MLB club desks with MLB percentiles and sample sizes.',
  openGraph: { siteName: SITE_NAME, type: 'website', url: SITE_URL },
  twitter: { card: 'summary_large_image' },
  // og:image comes from src/app/opengraph-image.tsx (our own image).
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={redhat.variable}>
      <body className="antialiased">
        <GoogleAnalytics />
        <HeadshotFallback />
        <ReferralCapture />
        <SiteSchema />
        {children}
        <SiteFooter />
        <SignupModal />
        <CookieConsent />
        {process.env.NODE_ENV === 'development' && <DevViewSwitcher />}
      </body>
    </html>
  );
}