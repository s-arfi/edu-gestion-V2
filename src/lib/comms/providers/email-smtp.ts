import nodemailer from "nodemailer";

export type EmailSendInput = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

export type ProviderResult =
  | { ok: true; messageId: string }
  | { ok: false; code: "PENDING_CONFIG" | "SEND_ERROR"; error: string };

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_HOST.trim());
}

export async function sendEmailSmtp(input: EmailSendInput): Promise<ProviderResult> {
  if (!isSmtpConfigured()) {
    return {
      ok: false,
      code: "PENDING_CONFIG",
      error:
        "SMTP non configuré (SMTP_HOST manquant). Aucun e-mail n'a été envoyé.",
    };
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const secure =
    process.env.SMTP_SECURE === "true" ||
    process.env.SMTP_SECURE === "1" ||
    port === 465;

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth:
      process.env.SMTP_USER
        ? {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASS || "",
          }
        : undefined,
  });

  try {
    const info = await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER || "noreply@localhost",
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html || undefined,
    });
    return { ok: true, messageId: String(info.messageId || "smtp-ok") };
  } catch (err) {
    return {
      ok: false,
      code: "SEND_ERROR",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
