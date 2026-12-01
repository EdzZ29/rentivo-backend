import {
  LogMailTransport,
  type MailModuleOptions,
  SmtpTransport,
} from '@nestjs/mail';
import type { AppConfig } from './app-config.js';

/**
 * Outgoing email: SMTP (Gmail for now) when an account is configured, otherwise every email is
 * written to the log instead of being sent (development without credentials).
 */
export function mailOptions(config: AppConfig): MailModuleOptions {
  const { smtp, fromName, fromAddress } = config.mail;
  return {
    transport: smtp
      ? new SmtpTransport({
          host: smtp.host,
          port: smtp.port,
          // 465 uses TLS from the first byte; other ports must upgrade with STARTTLS.
          secure: smtp.port === 465,
          ...(smtp.port === 465 ? {} : { startTls: 'required' as const }),
          auth: { user: smtp.user, pass: smtp.password },
        })
      : new LogMailTransport({ body: true }),
    from: { name: fromName, address: fromAddress },
  };
}
