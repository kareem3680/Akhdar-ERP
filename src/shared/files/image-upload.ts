import { extname } from 'node:path';
import { HttpStatus } from '@nestjs/common';
import type { FileInterceptor } from '@nestjs/platform-express';
import { ApiError } from '../../common/exceptions/api-error.js';

/** Multer options, as `FileInterceptor` takes them. */
export type MulterOptions = NonNullable<Parameters<typeof FileInterceptor>[1]>;
type FileFilter = NonNullable<MulterOptions['fileFilter']>;

const IMAGE = /jpeg|jpg|png|gif|webp/;

/** Legacy image upload: jpeg, png, gif or webp (extension and type) of at most 10 MB, in memory. */
export const IMAGE_UPLOAD: MulterOptions = {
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
