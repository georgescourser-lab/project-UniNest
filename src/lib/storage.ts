import { db } from '@/lib/cloudStore';

/**
 * Listing media lives in the public Supabase Storage bucket `property-images`;
 * the database only stores the resulting public URLs.
 */
const BUCKET = 'property-images';

const EXT_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_VIDEO_BYTES = 60 * 1024 * 1024;

function randomName(ext: string) {
  return `${Date.now()}_${Math.random().toString(36).slice(2, 10)}.${ext}`;
}

export async function uploadBytes(folder: string, bytes: Buffer, contentType: string): Promise<string> {
  const type = contentType.toLowerCase();
  const ext = EXT_BY_TYPE[type];
  if (!ext) throw new Error(`Unsupported file type: ${contentType}`);
  const limit = type.startsWith('video/') ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (bytes.length > limit) throw new Error(`File is too large (max ${Math.round(limit / 1024 / 1024)} MB).`);

  const path = `${folder.replace(/[^a-zA-Z0-9/_-]/g, '')}/${randomName(ext)}`;
  const { error } = await db().storage.from(BUCKET).upload(path, bytes, {
    contentType: type,
    cacheControl: '31536000',
    upsert: false,
  });
  if (error) throw new Error(`Upload failed: ${error.message}`);
  return db().storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

export async function uploadFile(folder: string, file: File): Promise<string> {
  const type = file.type || guessType(file.name);
  return uploadBytes(folder, Buffer.from(await file.arrayBuffer()), type);
}

/** Uploads a `data:image/...;base64,` URL (client-compressed photo) and returns its public URL. */
export async function uploadDataUrl(folder: string, dataUrl: string): Promise<string> {
  const match = /^data:([a-z]+\/[a-z0-9.+-]+);base64,(.+)$/i.exec(dataUrl.trim());
  if (!match) throw new Error('Invalid image data.');
  return uploadBytes(folder, Buffer.from(match[2], 'base64'), match[1]);
}

/** Accepts uploaded http(s) URLs as-is, uploads data URLs; drops anything else. */
export async function normalizeMediaList(folder: string, sources: string[]): Promise<string[]> {
  const out: string[] = [];
  for (const src of sources) {
    const s = (src || '').trim();
    if (!s) continue;
    if (s.startsWith('data:')) out.push(await uploadDataUrl(folder, s));
    else if (/^https?:\/\//i.test(s)) out.push(s);
  }
  return out;
}

function guessType(name: string): string {
  const ext = (name.split('.').pop() || '').toLowerCase();
  const found = Object.entries(EXT_BY_TYPE).find(([, e]) => e === ext || (ext === 'jpeg' && e === 'jpg'));
  return found ? found[0] : 'application/octet-stream';
}

const PUBLIC_MARKER = `/storage/v1/object/public/${BUCKET}/`;

/** Extracts the Storage object key for our bucket from a Supabase public URL, or null for external URLs. */
export function extractStoragePath(url: string): string | null {
  const clean = String(url || '').trim();
  if (!clean) return null;
  const idx = clean.indexOf(PUBLIC_MARKER);
  if (idx === -1) return null;
  const rawPath = clean.slice(idx + PUBLIC_MARKER.length).split('?')[0].replace(/^\/+/, '');
  if (!rawPath) return null;
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath;
  }
}

/** Deletes Supabase Storage objects for any URLs belonging to our bucket; ignores external URLs gracefully. */
export async function deleteStorageUrls(urls: string[]): Promise<number> {
  const paths = Array.from(
    new Set(urls.map((u) => extractStoragePath(u)).filter((p): p is string => Boolean(p)))
  );
  if (!paths.length) return 0;

  let removed = 0;
  for (let i = 0; i < paths.length; i += 100) {
    const chunk = paths.slice(i, i + 100);
    try {
      const { data, error } = await db().storage.from(BUCKET).remove(chunk);
      if (!error) removed += Array.isArray(data) && data.length ? data.length : chunk.length;
    } catch {}
  }
  return removed;
}
