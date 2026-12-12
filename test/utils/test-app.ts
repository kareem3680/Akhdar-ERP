import { randomBytes } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PasswordHasher } from '@nestjs/authentication';
import { InMemoryMailTransport, MailTransport } from '@nestjs/mail';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { DocumentStorage } from '../../src/shared/files/document-storage.js';
import { ImageStorage } from '../../src/shared/files/image-storage.js';
import { InMemoryDocumentStorage, InMemoryImageStorage } from './files.js';

export interface TestApp {
  app: NestExpressApplication;
  dataSource: DataSource;
  /** Every mail the app sent, instead of delivering it. */
  mailbox: InMemoryMailTransport;
  /** Uploaded images and documents, instead of Cloudinary and Google Drive. */
  images: InMemoryImageStorage;
  documents: InMemoryDocumentStorage;
  close: () => Promise<void>;
}

function adminClient(): Client {
  return new Client({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: 'postgres',
  });
}

/**
 * Boots the real AppModule against a fresh database of its own (one per test file),
 * with every migration applied and the same setup as main.ts.
 */
export async function createTestApp(): Promise<TestApp> {
  const database = `akhdar_test_${randomBytes(6).toString('hex')}`;
  const admin = adminClient();
  await admin.connect();
  await admin.query(`CREATE DATABASE "${database}"`);
  await admin.end();

  process.env.DB_DATABASE = database;
  process.env.DB_MIGRATIONS_RUN = 'true';

  const { AppModule } = await import('../../src/app.module.js');
  const { configureApp } = await import('../../src/app.setup.js');
  const mailbox = new InMemoryMailTransport();
  const images = new InMemoryImageStorage();
  const documents = new InMemoryDocumentStorage();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  })
    .overrideProvider(MailTransport)
    .useValue(mailbox)
    .overrideProvider(ImageStorage)
    .useValue(images)
    .overrideProvider(DocumentStorage)
    .useValue(documents)
    // The production cost takes ~0.3 s and 128 MiB per hash.
    .overrideProvider(PasswordHasher)
    .useValue(new PasswordHasher({ logN: 10 }))
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({
    bodyParser: false,
    logger: ['error', 'warn'],
  });
  configureApp(app);
  await app.init();

  return {
    app,
    dataSource: app.get(DataSource),
    mailbox,
    images,
    documents,
    close: async () => {
      await app.close();
      const cleanup = adminClient();
      await cleanup.connect();
      await cleanup.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
      await cleanup.end();
    },
  };
}
