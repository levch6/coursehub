import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

export interface Mail {
  to: string;
  subject: string;
  text: string;
  html: string;
  headers?: Record<string, string>;
}

/** SMTP: Mailpit locally, a real provider in production (same settings). */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transport: Transporter;
  private readonly from: string;

  constructor(config: ConfigService) {
    const port = Number(config.get('SMTP_PORT') || 1025);
    const user = config.get<string>('SMTP_USER');
    this.transport = nodemailer.createTransport({
      host: config.get<string>('SMTP_HOST') || 'localhost',
      port,
      secure: port === 465,
      // 587 is STARTTLS: refuse to send credentials if the server does not upgrade
      requireTLS: port === 587,
      auth: user ? { user, pass: config.get<string>('SMTP_PASS') } : undefined,
      // nodemailer waits minutes by default; a letter is never worth that
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    this.from =
      config.get<string>('MAIL_FROM') || 'CourseHub <no-reply@coursehub.local>';
  }

  async send(mail: Mail): Promise<void> {
    await this.transport.sendMail({ from: this.from, ...mail });
    this.logger.log(`mail "${mail.subject}" sent to ${maskEmail(mail.to)}`);
  }
}

/** Logs keep no full addresses: o***@example.com. */
export function maskEmail(email: string): string {
  const at = email.indexOf('@');
  return at > 0 ? `${email[0]}***${email.slice(at)}` : '***';
}
