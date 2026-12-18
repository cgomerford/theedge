// src/lib/gcs.ts
//
// Google Cloud Storage client for uploaded images (replaces Supabase Storage, which our database host does not serve).
// Credentials: Application Default Credentials. On Cloud Run that is the service account; locally it is `gcloud auth application-default login`.
// Buckets are public-read, so a stored file is served at https://storage.googleapis.com/<bucket>/<name>.
import { Storage } from '@google-cloud/storage'

let client: Storage | null = null
export function getStorage(): Storage {
  if (!client) client = new Storage()
  return client
}

export const ARTICLE_IMAGES_BUCKET = process.env.GCS_ARTICLE_IMAGES_BUCKET || 'xlab9-article-images'
export const publicUrl = (bucket: string, name: string) => `https://storage.googleapis.com/${bucket}/${encodeURIComponent(name)}`
