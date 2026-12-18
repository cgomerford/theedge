// app/api/admin/upload/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { ARTICLE_IMAGES_BUCKET as BUCKET, getStorage, publicUrl } from '@/lib/gcs';
import { isAdminRequest } from '@/lib/admin-auth';
import { log } from '@/lib/log'

const MAX_BYTES = 8 * 1024 * 1024; // 8MB — plenty for a chart PNG, keeps abuse limited

export async function POST(req: NextRequest) {
  if (!(await isAdminRequest(req))) return NextResponse.json({ error: 'Not signed in' }, { status: 401 });

  const formData = await req.formData();
  const file = formData.get('file');

  if (!file || !(file instanceof File)) {
    return NextResponse.json({ error: 'No file provided' }, { status: 400 });
  }

  if (!file.type.startsWith('image/')) {
    return NextResponse.json({ error: 'File must be an image' }, { status: 400 });
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Image too large (max 8MB)' }, { status: 400 });
  }

  // File types differ from extensions ("svg+xml"): keep only the letters.
  const ext = (file.type.split('/')[1] ?? 'png').replace(/\+.*$/, '').replace(/[^a-z0-9]/gi, '') || 'png';
  const path = `${crypto.randomUUID()}.${ext}`;

  try {
    await getStorage().bucket(BUCKET).file(path).save(Buffer.from(await file.arrayBuffer()), {
      contentType: file.type,
      resumable: false,
      metadata: { cacheControl: 'public, max-age=31536000' }, // 1 year: images never change after upload
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    log.error('POST /api/admin/upload', 'GCS upload error', msg);
    return NextResponse.json({ error: `Upload failed: ${msg.slice(0, 200)}` }, { status: 500 });
  }

  return NextResponse.json({ url: publicUrl(BUCKET, path) }, { status: 200 });
}
