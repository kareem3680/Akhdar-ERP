import type { Env } from '../../config/env.validation.js';

export type MailTransportName = 'smtp' | 'brevo' | 'log';

export interface MailSettings {
  transport: MailTransportName;
  smtpUrl?: string;
  brevoApiKey?: string;
  from: string;
  brandName: string;
}

type MailEnv = Pick<Env, 'NODE_ENV'> &
  Partial<
    Pick<
      Env,
      | 'MAIL_TRANSPORT'
      | 'SMTP_URL'
      | 'BREVO_API_KEY'
      | 'MAIL_FROM'
      | 'MAIL_BRAND_NAME'
      | 'EMAIL_FROM'
      | 'EMAIL_BRAND_NAME'
    >
  >;

/**
 * MAIL_TRANSPORT, or by default: in production Brevo when its key is set (the legacy
 * deployment, whose host blocks SMTP) and SMTP otherwise; elsewhere mail is only logged.
 * Throws when the chosen transport is not configured.
 */
export function resolveMailSettings(env: MailEnv): MailSettings {
  const production = env.NODE_ENV === 'production';
  const transport =
    env.MAIL_TRANSPORT ??
    (production ? (env.BREVO_API_KEY ? 'brevo' : 'smtp') : 'log');
  const from =
    env.MAIL_FROM ??
    env.EMAIL_FROM ??
    (production ? undefined : 'noreply@example.com');

  if (production && transport === 'log')
    throw new Error('MAIL_TRANSPORT=log is not allowed in production');
  if (transport === 'smtp' && !env.SMTP_URL)
    throw new Error('MAIL_TRANSPORT=smtp needs SMTP_URL');
  if (transport === 'brevo' && !env.BREVO_API_KEY)
    throw new Error('MAIL_TRANSPORT=brevo needs BREVO_API_KEY');
  if (!from) throw new Error('Set MAIL_FROM (or the legacy EMAIL_FROM)');

  return {
    transport,
    smtpUrl: env.SMTP_URL,
    brevoApiKey: env.BREVO_API_KEY,
    from,
    brandName: env.MAIL_BRAND_NAME ?? env.EMAIL_BRAND_NAME ?? 'Akhdar',
  };
}

export const MAIL_SETTINGS = Symbol('MAIL_SETTINGS');

const MAIL_KEYS = [
  'NODE_ENV',
  'MAIL_TRANSPORT',
  'SMTP_URL',
  'BREVO_API_KEY',
  'MAIL_FROM',
  'MAIL_BRAND_NAME',
  'EMAIL_FROM',
  'EMAIL_BRAND_NAME',
] as const;

export function mailSettingsFrom(config: {
  get(key: string): unknown;
}): MailSettings {
  return resolveMailSettings(
    Object.fromEntries(
      MAIL_KEYS.map((key) => [key, config.get(key)]),
    ) as MailEnv,
  );
}
