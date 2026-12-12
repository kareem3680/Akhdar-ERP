import type { UploadedFile } from './uploaded-file.js';

export interface StoredDocument {
  fileId: string;
  viewLink?: string;
  downloadLink?: string;
}

/** Documents readable by anyone with the link (legacy: Google Drive). Tests replace it. */
export abstract class DocumentStorage {
  abstract upload(files: UploadedFile[]): Promise<StoredDocument[]>;
  /** Deletes every file; throws when any could not be deleted. */
  abstract delete(fileIds: string[]): Promise<void>;
}
