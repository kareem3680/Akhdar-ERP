import { randomBytes } from 'node:crypto';
import {
  DocumentStorage,
  type StoredDocument,
} from '../../src/shared/files/document-storage.js';
import {
  ImageStorage,
  type StoredImage,
} from '../../src/shared/files/image-storage.js';
import type { UploadedFile } from '../../src/shared/files/uploaded-file.js';

/** Keeps images in memory; `failNext` makes the next upload fail. */
export class InMemoryImageStorage extends ImageStorage {
  readonly images = new Map<string, { folder: string; file: UploadedFile }>();
  readonly deleted: string[] = [];
  failNext = false;

  async upload(file: UploadedFile, folder: string): Promise<StoredImage> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('image upload failed');
    }
    const publicId = `${folder}/${randomBytes(6).toString('hex')}`;
    const url = `https://res.cloudinary.com/test/image/upload/v1/${publicId}.png`;
    this.images.set(url, { folder, file });
    return { url, publicId };
  }

  async delete(url: string): Promise<boolean> {
    this.deleted.push(url);
    return this.images.delete(url);
  }
}

/** Keeps documents in memory; `failNext` makes the next upload or delete fail. */
export class InMemoryDocumentStorage extends DocumentStorage {
  readonly files = new Map<string, UploadedFile>();
  failNext = false;

  async upload(files: UploadedFile[]): Promise<StoredDocument[]> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('document upload failed');
    }
    return files.map((file) => {
      const fileId = randomBytes(8).toString('hex');
      this.files.set(fileId, file);
      return {
        fileId,
        viewLink: `https://drive.example/${fileId}/view`,
        downloadLink: `https://drive.example/${fileId}/download`,
      };
    });
  }

  async delete(fileIds: string[]): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('document delete failed');
    }
    for (const fileId of fileIds) this.files.delete(fileId);
  }
}
