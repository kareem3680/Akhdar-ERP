import { createHash, randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { ImageStorage, type StoredImage } from './image-storage.js';
import type { UploadedFile } from './uploaded-file.js';

export interface CloudinaryCredentials {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

const TIMEOUT_MS = 30_000;

/** Cloudinary's request signature: SHA-1 of the sorted parameters followed by the secret. */
export function cloudinarySignature(
  params: Record<string, string>,
  apiSecret: string,
): string {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return createHash('sha1')
    .update(payload + apiSecret)
    .digest('hex');
}

/** Legacy `extractPublicIdFromUrl`: folder path and file name without extension. */
export function cloudinaryPublicId(url: string): string | null {
  if (!url.includes('cloudinary.com')) return null;
  const parts = url.split('/');
  const publicId = (parts[parts.length - 1] ?? '').split('.')[0] ?? '';
  const upload = parts.indexOf('upload');
  if (upload > 0) {
    const folders = parts.slice(upload + 2, -1);
    if (folders.length > 0) return `${folders.join('/')}/${publicId}`;
  }
  return publicId || null;
}

/** Cloudinary through its upload API (the legacy SDK calls, without the SDK). */
export class CloudinaryImageStorage extends ImageStorage {
  private readonly logger = new Logger(CloudinaryImageStorage.name);

  constructor(private readonly credentials: CloudinaryCredentials | null) {
    super();
  }

  async upload(file: UploadedFile, folder: string): Promise<StoredImage> {
    const credentials = this.require();
    const params = {
      folder,
      public_id: `${randomUUID()}-${Date.now()}`,
      timestamp: String(Math.floor(Date.now() / 1000)),
    };
    const form = new FormData();
    for (const [key, value] of Object.entries(params)) form.set(key, value);
    form.set('api_key', credentials.apiKey);
    form.set('signature', cloudinarySignature(params, credentials.apiSecret));
    form.set(
      'file',
      `data:${file.mimetype};base64,${file.buffer.toString('base64')}`,
    );
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${credentials.cloudName}/auto/upload`,
      { method: 'POST', body: form, signal: AbortSignal.timeout(TIMEOUT_MS) },
    );
    if (!response.ok) {
      throw new Error(
        `Cloudinary upload failed with status ${response.status}`,
      );
    }
    const body = (await response.json()) as {
      secure_url?: string;
      public_id?: string;
    };
    if (!body.secure_url || !body.public_id) {
      throw new Error('Cloudinary upload returned no URL');
    }
    return { url: body.secure_url, publicId: body.public_id };
  }

  async delete(url: string): Promise<boolean> {
    const publicId = cloudinaryPublicId(url);
    if (!publicId) return true;
    try {
      const credentials = this.require();
      const params = {
        public_id: publicId,
        timestamp: String(Math.floor(Date.now() / 1000)),
      };
      const response = await fetch(
        `https://api.cloudinary.com/v1_1/${credentials.cloudName}/image/destroy`,
        {
          method: 'POST',
          body: new URLSearchParams({
            ...params,
            api_key: credentials.apiKey,
            signature: cloudinarySignature(params, credentials.apiSecret),
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      if (!response.ok) throw new Error(`status ${response.status}`);
      return true;
    } catch (error) {
      this.logger.warn('Cloudinary delete failed', {
        publicId,
        error: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  }

  private require(): CloudinaryCredentials {
    if (!this.credentials) throw new Error('Cloudinary is not configured');
    return this.credentials;
  }
}
