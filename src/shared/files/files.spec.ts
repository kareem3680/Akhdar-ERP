import { createHash } from 'node:crypto';
import {
  cloudinaryPublicId,
  cloudinarySignature,
} from './cloudinary-image.storage.js';
import { driveUploadBody } from './google-drive-document.storage.js';

describe('cloudinarySignature', () => {
  it('signs the sorted parameters followed by the secret', () => {
    expect(
      cloudinarySignature({ timestamp: '100', folder: 'ERP/users' }, 'secret'),
    ).toBe(
      createHash('sha1')
        .update('folder=ERP/users&timestamp=100secret')
        .digest('hex'),
    );
  });
});

describe('cloudinaryPublicId', () => {
  it('keeps the folders after the version and drops the extension', () => {
    expect(
      cloudinaryPublicId(
        'https://res.cloudinary.com/demo/image/upload/v1712/ERP/users/abc-1.png',
      ),
    ).toBe('ERP/users/abc-1');
  });

  it('answers the file name alone when there is no folder', () => {
    expect(
      cloudinaryPublicId(
        'https://res.cloudinary.com/demo/image/upload/v1712/abc.jpg',
      ),
    ).toBe('abc');
  });

  it('ignores URLs that are not Cloudinary', () => {
    expect(cloudinaryPublicId('https://example.com/a.png')).toBeNull();
  });
});

describe('driveUploadBody', () => {
  it('puts the JSON metadata first, then the file bytes', () => {
    const body = driveUploadBody(
      { name: 'cv.pdf' },
      {
        buffer: Buffer.from('%PDF'),
        mimetype: 'application/pdf',
        originalname: 'cv.pdf',
        size: 4,
      },
      'b',
    ).toString();
    expect(body).toBe(
      '--b\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' +
        '{"name":"cv.pdf"}\r\n' +
        '--b\r\nContent-Type: application/pdf\r\n\r\n%PDF\r\n--b--',
    );
  });
});
