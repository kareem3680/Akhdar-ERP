import { extname } from 'node:path';
import { HttpStatus } from '@nestjs/common';
import type { FileInterceptor } from '@nestjs/platform-express';
import { ApiError } from '../../../common/exceptions/api-error.js';

/** Multer options, as `FileInterceptor` takes them. */
type MulterOptions = NonNullable<Parameters<typeof FileInterceptor>[1]>;
type FileFilter = NonNullable<MulterOptions['fileFilter']>;

const IMAGE = /jpeg|jpg|png|gif|webp/;

/** Legacy avatar upload: one image (jpeg, png, gif, webp) of at most 10 MB, kept in memory. */
export const AVATAR_UPLOAD: MulterOptions = {
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: ((_req, file, accept) => {
    if (
      IMAGE.test(extname(file.originalname).toLowerCase()) &&
      IMAGE.test(file.mimetype)
    ) {
      accept(null, true);
    } else {
      accept(
        new ApiError('Only image files are allowed', HttpStatus.BAD_REQUEST),
        false,
      );
    }
  }) satisfies FileFilter,
};

/** Legacy document upload: up to 2 PDFs of at most 5 MB each, in `documents`. */
export const DOCUMENT_FIELDS = [
  { name: 'documents', maxCount: 2 },
  { name: 'documentsForDriver', maxCount: 2 },
];
export const DOCUMENT_UPLOAD: MulterOptions = {
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: ((_req, file, accept) => {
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
  }) satisfies FileFilter,
};
