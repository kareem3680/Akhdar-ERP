import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LogMailTransport, MailModule, SmtpTransport } from '@nestjs/mail';
import { BrevoTransport } from './brevo.transport.js';
import { EmailService } from './email.service.js';
import {
  MAIL_SETTINGS,
  mailSettingsFrom,
  type MailSettings,
} from './mail-settings.js';

function createTransport(settings: MailSettings) {
  switch (settings.transport) {
    case 'smtp':
      return new SmtpTransport({ url: settings.smtpUrl });
    case 'brevo':
      return new BrevoTransport(settings.brevoApiKey);
    case 'log':
      return new LogMailTransport({ body: false });
  }
}

@Global()
@Module({
  imports: [
    MailModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const settings = mailSettingsFrom(config);
        return {
          transport: createTransport(settings),
          from: { name: settings.brandName, address: settings.from },
        };
      },
    }),
  ],
  providers: [
    {
      provide: MAIL_SETTINGS,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => mailSettingsFrom(config),
    },
    EmailService,
  ],
  exports: [EmailService],
})
export class EmailModule {}
