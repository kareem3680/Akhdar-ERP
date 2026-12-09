import {
  MailProviderError,
  MailTransport,
  type MailMessage,
  type MailTransportResult,
  type MailTransportSendOptions,
} from '@nestjs/mail';

const BREVO_URL = 'https://api.brevo.com/v3/smtp/email';

/**
 * Brevo's HTTP API, as the legacy app used it: the hosting platform blocks SMTP,
 * so the package's SMTP transport cannot replace it.
 */
export class BrevoTransport extends MailTransport {
  constructor(private readonly apiKey: string | undefined) {
    super();
  }

  async send(
    message: MailMessage,
    { signal, idempotencyKey }: MailTransportSendOptions,
  ): Promise<MailTransportResult> {
    const response = await fetch(BREVO_URL, {
      method: 'POST',
      signal,
      headers: {
        'api-key': this.apiKey ?? '',
        'content-type': 'application/json',
        accept: 'application/json',
        ...(idempotencyKey ? { 'idempotency-key': idempotencyKey } : {}),
      },
      body: JSON.stringify({
        sender: { email: message.from.address, name: message.from.name },
        to: message.to.map(({ address, name }) => ({ email: address, name })),
        subject: message.subject,
        htmlContent: message.html,
        textContent: message.text,
      }),
    });
    const body = await response.text();
    if (!response.ok) {
      throw new MailProviderError({
        provider: 'brevo',
        status: response.status,
        detail: body.slice(0, 500),
      });
    }
    const messageId = (JSON.parse(body) as { messageId?: unknown }).messageId;
    return {
      accepted: message.envelope.to,
      providerMessageId: typeof messageId === 'string' ? messageId : undefined,
    };
  }
}
