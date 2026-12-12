import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { DocumentStorage, type StoredDocument } from './document-storage.js';
import type { UploadedFile } from './uploaded-file.js';

export interface GoogleDriveCredentials {
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  folderId?: string;
}

const TIMEOUT_MS = 30_000;
const RETRY_STATUSES = new Set([429, 500, 503]);
const DRIVE = 'https://www.googleapis.com/drive/v3/files';

class DriveError extends Error {
  constructor(
    readonly status: number,
    operation: string,
  ) {
    super(`Google Drive ${operation} failed with status ${status}`);
  }
}

/** The multipart/related body of a Drive upload: JSON metadata, then the file bytes. */
export function driveUploadBody(
  metadata: Record<string, unknown>,
  file: UploadedFile,
  boundary: string,
): Buffer {
  return Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n` +
        `${JSON.stringify(metadata)}\r\n` +
        `--${boundary}\r\nContent-Type: ${file.mimetype}\r\n\r\n`,
    ),
    file.buffer,
    Buffer.from(`\r\n--${boundary}--`),
  ]);
}

/** Google Drive through its REST API, signed in with the legacy OAuth refresh token. */
export class GoogleDriveDocumentStorage extends DocumentStorage {
  private token?: { value: string; expiresAt: number };

  constructor(private readonly credentials: GoogleDriveCredentials | null) {
    super();
  }

  async upload(files: UploadedFile[]): Promise<StoredDocument[]> {
    return Promise.all(files.map((file) => this.uploadOne(file)));
  }

  async delete(fileIds: string[]): Promise<void> {
    const results = await Promise.allSettled(
      fileIds.map((fileId) =>
        this.request(`${DRIVE}/${encodeURIComponent(fileId)}`, 'delete', {
          method: 'DELETE',
        }),
      ),
    );
    const failed = results.filter((result) => result.status === 'rejected');
    if (failed.length > 0) {
      throw new Error(
        `Google Drive could not delete ${failed.length} of ${fileIds.length} files`,
      );
    }
  }

  private async uploadOne(file: UploadedFile): Promise<StoredDocument> {
    const boundary = randomUUID();
    const folderId = this.credentials?.folderId;
    const metadata = {
      name: file.originalname.replace(/[^\w.-]/g, '_'),
      mimeType: file.mimetype || 'application/pdf',
      ...(folderId ? { parents: [folderId] } : {}),
    };
    const created = (await (
      await this.request(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink,webContentLink',
        'upload',
        {
          method: 'POST',
          headers: {
            'content-type': `multipart/related; boundary=${boundary}`,
          },
          body: new Uint8Array(driveUploadBody(metadata, file, boundary)),
        },
      )
    ).json()) as { id: string; webViewLink?: string; webContentLink?: string };

    await this.request(
      `${DRIVE}/${encodeURIComponent(created.id)}/permissions`,
      'share',
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: 'reader', type: 'anyone' }),
      },
    );
    return {
      fileId: created.id,
      viewLink: created.webViewLink,
      downloadLink: created.webContentLink,
    };
  }

  /** One Drive call with the access token, retried on 429/500/503 like the legacy helper. */
  private async request(
    url: string,
    operation: string,
    init: RequestInit,
  ): Promise<Response> {
    for (let attempt = 1; ; attempt++) {
      const response = await fetch(url, {
        ...init,
        headers: {
          ...(init.headers as Record<string, string>),
          authorization: `Bearer ${await this.accessToken()}`,
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return response;
      if (attempt >= 3 || !RETRY_STATUSES.has(response.status)) {
        throw new DriveError(response.status, operation);
      }
      await sleep(1000);
    }
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) {
      return this.token.value;
    }
    const credentials = this.credentials;
    if (!credentials) throw new Error('Google Drive is not configured');
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        client_id: credentials.clientId,
        client_secret: credentials.clientSecret,
        refresh_token: credentials.refreshToken,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new DriveError(response.status, 'sign-in');
    const body = (await response.json()) as {
      access_token: string;
      expires_in: number;
    };
    this.token = {
      value: body.access_token,
      expiresAt: Date.now() + body.expires_in * 1000,
    };
    return body.access_token;
  }
}
