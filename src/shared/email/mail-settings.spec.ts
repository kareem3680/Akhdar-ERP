import { describe, expect, it } from 'vitest';
import { resolveMailSettings } from './mail-settings.js';

const base = { NODE_ENV: 'development' as const };

describe('resolveMailSettings', () => {
  it('only logs mail outside production by default', () => {
    expect(resolveMailSettings(base)).toMatchObject({
      transport: 'log',
      from: 'noreply@example.com',
      brandName: 'Akhdar',
    });
  });

  it('keeps the legacy Brevo deployment working in production', () => {
    expect(
      resolveMailSettings({
        NODE_ENV: 'production',
        BREVO_API_KEY: 'key',
        EMAIL_FROM: 'erp@akhdar.example',
        EMAIL_BRAND_NAME: 'Akhdar',
      }),
    ).toMatchObject({
      transport: 'brevo',
      from: 'erp@akhdar.example',
      brandName: 'Akhdar',
    });
  });

  it('prefers the MAIL_* names and an explicit transport', () => {
    expect(
      resolveMailSettings({
        NODE_ENV: 'production',
        MAIL_TRANSPORT: 'smtp',
        SMTP_URL: 'smtps://u:p@smtp.example.com:465',
        BREVO_API_KEY: 'key',
        MAIL_FROM: 'new@example.com',
        EMAIL_FROM: 'old@example.com',
      }),
    ).toMatchObject({ transport: 'smtp', from: 'new@example.com' });
  });

  it('refuses incomplete or unsafe production settings', () => {
    expect(() =>
      resolveMailSettings({ NODE_ENV: 'production', MAIL_FROM: 'a@b.co' }),
    ).toThrow(/SMTP_URL/);
    expect(() =>
      resolveMailSettings({ NODE_ENV: 'production', MAIL_TRANSPORT: 'log' }),
    ).toThrow(/not allowed/);
    expect(() =>
      resolveMailSettings({ NODE_ENV: 'production', BREVO_API_KEY: 'key' }),
    ).toThrow(/MAIL_FROM/);
    expect(() =>
      resolveMailSettings({ ...base, MAIL_TRANSPORT: 'brevo' }),
    ).toThrow(/BREVO_API_KEY/);
  });
});
