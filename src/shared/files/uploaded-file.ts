/** The parts of a multer memory-storage file the storage providers use. */
export interface UploadedFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}
