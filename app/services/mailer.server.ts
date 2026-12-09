/**
 * Outgoing e-mail. Nothing is sent unless .env says how:
 *   MAIL_TEST_INBOX=1   → Ethereal, a fake inbox: messages are caught and can be viewed at a preview link,
 *                         nobody receives them (for development). Preview links are logged and appended to
 *                         <os temp>/vigour-mail-previews.log.
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM
 *                       → a real mailbox, e.g. a studio Gmail: smtp.gmail.com, 465, the address, an app password.
 *   MAIL_ONLY_TO        → optional, comma-separated: real sending only to these addresses (safety while testing).
 * With neither set, e-mails are skipped and the booking still works.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import nodemailer, { type Transporter } from "nodemailer";

export type MailResult =
  | { sent: true; previewUrl?: string }
  | { sent: false; reason: "not_configured" | "not_allowed" | "error"; detail?: string };

type Mailer = { transport: Transporter; from: string; testInbox: boolean };

let mailerPromise: Promise<Mailer | null> | null = null;

async function createMailer(): Promise<Mailer | null> {
  const studioName = process.env.MAIL_FROM_NAME || "Vigour Massage Studio";
  if (process.env.MAIL_TEST_INBOX === "1") {
    const account = await nodemailer.createTestAccount();
    const transport = nodemailer.createTransport({
      host: account.smtp.host,
      port: account.smtp.port,
      secure: account.smtp.secure,
      auth: { user: account.user, pass: account.pass },
    });
    return { transport, from: `"${studioName}" <${account.user}>`, testInbox: true };
  }

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  const port = Number(SMTP_PORT || 465);
  const transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
  return { transport, from: MAIL_FROM || `"${studioName}" <${SMTP_USER}>`, testInbox: false };
}

function getMailer() {
  if (!mailerPromise) {
    mailerPromise = createMailer().catch((err) => {
      console.error("Mail setup failed:", err);
      mailerPromise = null; // try again on the next e-mail
      return null;
    });
  }
  return mailerPromise;
}

/** True when real or test e-mails are set up (the dashboard says so before offering to notify). */
export function mailConfigured(): boolean {
  return process.env.MAIL_TEST_INBOX === "1" || !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function allowedRecipient(to: string): boolean {
  const only = (process.env.MAIL_ONLY_TO || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return only.length === 0 || only.includes(to.trim().toLowerCase());
}

export async function sendMail(message: {
  to: string;
  subject: string;
  text: string;
  html: string;
  replyTo?: string;
}): Promise<MailResult> {
  const mailer = await getMailer();
  if (!mailer) return { sent: false, reason: "not_configured" };
  if (!mailer.testInbox && !allowedRecipient(message.to)) {
    console.warn(`E-mail to ${message.to} skipped: not in MAIL_ONLY_TO`);
    return { sent: false, reason: "not_allowed" };
  }

  try {
    const info = await mailer.transport.sendMail({ from: mailer.from, ...message });
    if (!mailer.testInbox) return { sent: true };

    const previewUrl = nodemailer.getTestMessageUrl(info) || undefined;
    const line = `${new Date().toISOString()}  ${message.to}  ${message.subject}  ${previewUrl}\n`;
    console.log(`Test e-mail (not delivered): ${line.trim()}`);
    fs.appendFile(path.join(os.tmpdir(), "vigour-mail-previews.log"), line, () => {});
    return { sent: true, previewUrl };
  } catch (err) {
    console.error("Sending e-mail failed:", err);
    return { sent: false, reason: "error", detail: err instanceof Error ? err.message : String(err) };
  }
}
