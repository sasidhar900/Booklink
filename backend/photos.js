import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import sharp from 'sharp';
import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';

const directory = () => resolve(process.env.UPLOAD_DIR || 'uploads');
export const localPath = key => resolve(directory(), key + '.webp');
export const multipart = multer({
  storage: multer.memoryStorage(),
  limits: { files: 6, fileSize: 6 * 1024 * 1024, fields: 1, fieldSize: 32000 }
}).array('photos', 6);

export function configurePhotos() {
  const { CLOUDINARY_CLOUD_NAME: cloud_name, CLOUDINARY_API_KEY: api_key, CLOUDINARY_API_SECRET: api_secret } = process.env;
  if (cloud_name && api_key && api_secret) cloudinary.config({ cloud_name, api_key, api_secret, secure: true });
  else if (cloud_name || api_key || api_secret || process.env.NODE_ENV === 'production') {
    throw new Error('Set all three Cloudinary credentials for uploads');
  }
}

export async function storePhoto(file) {
  let bytes;
  try {
    const image = sharp(file.buffer, { limitInputPixels: 32000000 });
    const meta = await image.metadata();
    if (!['jpeg', 'png', 'webp'].includes(meta.format) || meta.pages > 1) throw Error();
    bytes = await image.rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 }).toBuffer();
  } catch {
    throw Object.assign(Error('Choose a valid JPEG, PNG or WebP under 32 megapixels.'), { status: 400 });
  }
  const key = randomUUID();
  if (process.env.CLOUDINARY_CLOUD_NAME) {
    const result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream({ public_id: 'booklink/' + key, resource_type: 'image' },
        (error, value) => error ? reject(error) : resolve(value)).end(bytes);
    });
    return { key, url: result.secure_url };
  }
  await mkdir(directory(), { recursive: true });
  await writeFile(localPath(key), bytes, { flag: 'wx' });
  return { key, url: '/books/photos/' + key };
}

export async function removePhotos(photos) {
  for (const photo of photos) {
    try {
      if (photo.url.startsWith('/books/photos/')) await unlink(localPath(photo.key));
      else await cloudinary.uploader.destroy('booklink/' + photo.key);
    } catch { console.warn('Photo cleanup failed', photo.key); }
  }
}
