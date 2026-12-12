import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.validation.js';
import { CloudinaryImageStorage } from './cloudinary-image.storage.js';
import { DocumentStorage } from './document-storage.js';
import { GoogleDriveDocumentStorage } from './google-drive-document.storage.js';
import { ImageStorage } from './image-storage.js';

type Config = ConfigService<Env, true>;

/**
 * Image and document storage. Missing credentials do not stop the app (the routes that
 * upload answer an error instead), as these integrations are optional for the rest of it.
 */
@Global()
@Module({
  providers: [
    {
      provide: ImageStorage,
      inject: [ConfigService],
      useFactory: (config: Config) => {
        const cloudName = config.get('CLOUDINARY_CLOUD_NAME', { infer: true });
        const apiKey = config.get('CLOUDINARY_API_KEY', { infer: true });
        const apiSecret = config.get('CLOUDINARY_API_SECRET', { infer: true });
        return new CloudinaryImageStorage(
          cloudName && apiKey && apiSecret
            ? { cloudName, apiKey, apiSecret }
            : null,
        );
      },
    },
    {
      provide: DocumentStorage,
      inject: [ConfigService],
      useFactory: (config: Config) => {
        const clientId = config.get('GOOGLE_CLIENT_ID', { infer: true });
        const clientSecret = config.get('GOOGLE_CLIENT_SECRET', {
          infer: true,
        });
        const refreshToken = config.get('GOOGLE_REFRESH_TOKEN', {
          infer: true,
        });
        return new GoogleDriveDocumentStorage(
          clientId && clientSecret && refreshToken
            ? {
                clientId,
                clientSecret,
                refreshToken,
                folderId: config.get('GOOGLE_DRIVE_FOLDER_ID', { infer: true }),
              }
            : null,
        );
      },
    },
  ],
  exports: [ImageStorage, DocumentStorage],
})
export class FilesModule {}
