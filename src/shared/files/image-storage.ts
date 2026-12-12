import type { UploadedFile } from './uploaded-file.js';

export interface StoredImage {
  url: string;
  publicId: string;
}

/** Public images (legacy: Cloudinary). Injected by this class; tests replace it. */
export abstract class ImageStorage {
  abstract upload(file: UploadedFile, folder: string): Promise<StoredImage>;
  /** Deletes the image behind a URL this storage returned; false when it could not. */
  abstract delete(url: string): Promise<boolean>;
}
