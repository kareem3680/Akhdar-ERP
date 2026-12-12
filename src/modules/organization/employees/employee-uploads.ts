import { extname } from 'node:path';
import { HttpStatus } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import {
  IMAGE_UPLOAD,
  type MulterOptions,
} from '../../../shared/files/image-upload.js';

/** Legacy avatar upload: one image. */
export const AVATAR_UPLOAD = IMAGE_UPLOAD;

/** Legacy document upload: up to 2 PDFs of at most 5 MB each, in `documents`. */
export const DOCUMENT_FIELDS = [
  { name: 'documents', maxCount: 2 },
  { name: 'documentsForDriver', maxCount: 2 },
];
export const DOCUMENT_UPLOAD: MulterOptions = {
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, accept) => {
    if (
      file.mimetype === 'application/pdf' &&
      extname(file.originalname).toLowerCase() === '.pdf'
    ) {
      accept(null, true);
    } else {
      accept(
        new ApiError(
          `🛑 Only PDF files are allowed. Invalid type: ${file.mimetype}`,
          HttpStatus.BAD_REQUEST,
        ),
        false,
      );
    }
  },
};
