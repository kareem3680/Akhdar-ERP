import { Inject, Injectable, Logger } from '@nestjs/common';
import { html, Mailer, type SafeHtml, unsafeHtml } from '@nestjs/mail';
import { MAIL_SETTINGS, type MailSettings } from './mail-settings.js';

/** Plain-text notices in the legacy branded layout. */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private readonly brand: string;

  constructor(
    private readonly mailer: Mailer,
    @Inject(MAIL_SETTINGS) settings: MailSettings,
  ) {
    this.brand = settings.brandName;
  }

  async send(to: string, subject: string, message: string): Promise<void> {
    await this.mailer.send({
      to,
      subject,
      html: this.layout(message),
      text: message,
    });
  }

  /** For notices whose failure must not fail the request (legacy: fire and forget). */
  sendInBackground(to: string, subject: string, message: string): void {
    this.send(to, subject, message).catch((error: unknown) => {
      this.logger.error(
        `Email "${subject}" could not be sent`,
        error instanceof Error ? error.message : undefined,
      );
    });
  }

  private layout(message: string): SafeHtml {
    const lines = message
      .split('\n')
      .flatMap((line, index) =>
        index === 0 ? [line] : [unsafeHtml('<br/>'), line],
      );
    return html`<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width,initial-scale=1" />
          <title>${this.brand}</title>
          <style>
            body {
              font-family:
                -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto,
                'Helvetica Neue', Arial;
              margin: 0;
              padding: 0;
              background: #f4f6f8;
            }
            .wrapper {
              width: 100%;
              padding: 24px 0;
            }
            .card {
              max-width: 700px;
              margin: 0 auto;
              background: #ffffff;
              border-radius: 8px;
              box-shadow: 0 2px 6px rgba(0, 0, 0, 0.06);
              overflow: hidden;
            }
            .header {
              background: linear-gradient(90deg, #0ea5a4, #06b6d4);
              color: #fff;
              padding: 18px 24px;
              font-size: 20px;
            }
            .body {
              padding: 24px;
              color: #111827;
              line-height: 1.6;
              font-size: 15px;
            }
            .footer {
              padding: 16px 24px;
              font-size: 13px;
              color: #6b7280;
              background: #fbfdff;
              text-align: center;
            }
          </style>
        </head>
        <body>
          <div class="wrapper">
            <div class="card">
              <div class="header">${this.brand}</div>
              <div class="body">${lines}</div>
              <div class="footer">
                This email was sent by ${this.brand}. If you didn’t expect this
                message, please ignore it.
              </div>
            </div>
          </div>
        </body>
      </html>`;
  }
}
