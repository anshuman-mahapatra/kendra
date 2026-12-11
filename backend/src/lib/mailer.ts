import nodemailer from 'nodemailer';
import { env } from '../config/env';

export interface OutboxEmail {
  id: string;
  to: string;
  subject: string;
  html: string;
  text: string;
  sentAt: string;
}

const devOutbox: OutboxEmail[] = [];

const transporter =
  env.SMTP_HOST && env.SMTP_USER
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        auth: {
          user: env.SMTP_USER,
          pass: env.SMTP_PASS,
        },
      })
    : null;

export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<void> {
  if (transporter) {
    await transporter.sendMail({
      from: env.EMAIL_FROM,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
    });
  }

  // Always capture in local dev outbox (capped at 50) so verification, reset & reminders
  // can be inspected in development without external SMTP credentials.
  if (env.NODE_ENV !== 'production') {
    devOutbox.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      to: params.to,
      subject: params.subject,
      html: params.html,
      text: params.text,
      sentAt: new Date().toISOString(),
    });
    if (devOutbox.length > 50) {
      devOutbox.pop();
    }
  }
}

export function getDevOutbox(toEmail?: string): OutboxEmail[] {
  if (!toEmail) return devOutbox;
  return devOutbox.filter((m) => m.to.toLowerCase() === toEmail.toLowerCase());
}
