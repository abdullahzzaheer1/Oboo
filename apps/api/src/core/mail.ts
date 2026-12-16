/**
 * Emails. With SMTP_URL set they go out through that email service. Without it, in development,
 * they land in the Mailbox, a table the Mailbox page reads, so every flow can be tried on one
 * computer. In production without SMTP_URL nothing is sent and a warning is logged.
 */
import { BRAND } from '@oboo/shared';
import type { FastifyInstance } from 'fastify';
import type { Config } from '../config';
import { outboxEmails } from '../db/schema';

export interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export type MailMode = 'smtp' | 'mailbox' | 'off';
export const mailMode = (config: Config): MailMode =>
  config.smtpUrl ? 'smtp' : config.isProd ? 'off' : 'mailbox';

type Transport = { sendMail(message: Record<string, unknown>): Promise<unknown> };
const transports = new Map<string, Promise<Transport>>();

/** Sends an email. Throws when the email service refuses it, so callers decide what the person sees. */
export async function sendEmail(app: FastifyInstance, email: Email): Promise<void> {
  const subject = email.subject.replace(/[\r\n]+/g, ' ');
  const mode = mailMode(app.config);
  if (mode === 'mailbox') {
    await app.db
      .insert(outboxEmails)
      .values({ toAddress: email.to, subject, text: email.text, html: email.html });
    return;
  }
  if (mode === 'off') {
    app.log.warn({ subject }, 'Email not sent: set SMTP_URL to send emails');
    return;
  }
  const url = app.config.smtpUrl!;
  if (!transports.has(url)) {
    transports.set(
      url,
      import('nodemailer').then((m) => m.createTransport(url) as unknown as Transport),
    );
  }
  const transport = await transports.get(url)!;
  await transport.sendMail({
    from: app.config.mailFrom,
    to: email.to,
    subject,
    text: email.text,
    html: email.html,
  });
}

// ---------- what the emails say ----------

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** One short email with one button, the same shape for every email Oboo sends. */
function layout(o: { lines: string[]; button: { label: string; url: string }; footnote: string }) {
  const text = [...o.lines, '', `${o.button.label}: ${o.button.url}`, '', o.footnote].join('\n');
  const html = `<!DOCTYPE html><html><body style="margin:0;background:#fff4ec;font-family:Arial,Helvetica,sans-serif;color:#2a1608">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:14px;border:1px solid #f0e2d8">
<tr><td style="padding:26px 28px 8px;font-size:26px;font-weight:bold;color:#f26a1b">${escape(BRAND.name.toLowerCase())}</td></tr>
<tr><td style="padding:4px 28px 6px;font-size:16px;line-height:1.55">${o.lines.map((l) => `<p style="margin:0 0 12px">${escape(l)}</p>`).join('')}</td></tr>
<tr><td style="padding:4px 28px 22px"><a href="${escape(o.button.url)}" style="display:inline-block;background:#b94305;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:12px 22px;border-radius:10px">${escape(o.button.label)}</a></td></tr>
<tr><td style="padding:0 28px 24px;font-size:13px;line-height:1.5;color:#7a6658">${escape(o.footnote)}<br>If the button does not work, open this link: <a href="${escape(o.button.url)}" style="color:#b94305;word-break:break-all">${escape(o.button.url)}</a></td></tr>
</table></td></tr></table></body></html>`;
  return { text, html };
}

export function resetEmail(o: { to: string; name: string; url: string; minutes: number }): Email {
  return {
    to: o.to,
    subject: `Choose a new ${BRAND.name} password`,
    ...layout({
      lines: [
        `Hello ${o.name},`,
        `Someone asked to reset the password for this email. If it was you, choose a new one below. The link works once, for ${o.minutes} minutes.`,
      ],
      button: { label: 'Choose a new password', url: o.url },
      footnote: 'Not you? Ignore this email; your password stays the same.',
    }),
  };
}

export function inviteEmail(o: {
  to: string;
  name: string;
  inviter: string;
  company: string;
  role: string;
  url: string;
  days: number;
}): Email {
  return {
    to: o.to,
    subject: `${o.inviter} invited you to ${o.company} on ${BRAND.name}`,
    ...layout({
      lines: [
        `Hello ${o.name},`,
        `${o.inviter} added you to ${o.company} as ${o.role}. Join to see the apps the company uses.`,
      ],
      button: { label: `Join ${o.company}`, url: o.url },
      footnote: `This link works for ${o.days} days. Not expecting it? Ignore this email.`,
    }),
  };
}
