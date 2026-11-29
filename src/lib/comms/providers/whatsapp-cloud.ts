import type { ProviderResult } from "./email-smtp";

export type WhatsAppSendInput = {
  toE164: string;
  /** Free-form body used when no approved template name is set (Cloud API may reject). */
  body: string;
  templateName?: string | null;
  templateLanguage?: string;
  templateParams?: string[];
};

export function isWhatsAppConfigured(): boolean {
  return Boolean(
    process.env.WHATSAPP_TOKEN?.trim() &&
      process.env.WHATSAPP_PHONE_NUMBER_ID?.trim()
  );
}

export async function sendWhatsAppCloud(
  input: WhatsAppSendInput
): Promise<ProviderResult> {
  if (!isWhatsAppConfigured()) {
    return {
      ok: false,
      code: "PENDING_CONFIG",
      error:
        "WhatsApp Cloud API non configurée (WHATSAPP_TOKEN / WHATSAPP_PHONE_NUMBER_ID). Aucun message n'a été envoyé.",
    };
  }

  const version = process.env.WHATSAPP_API_VERSION || "v21.0";
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!;
  const url = `https://graph.facebook.com/${version}/${phoneNumberId}/messages`;

  const payload = input.templateName
    ? {
        messaging_product: "whatsapp",
        to: input.toE164,
        type: "template",
        template: {
          name: input.templateName,
          language: { code: input.templateLanguage || "fr" },
          components: input.templateParams?.length
            ? [
                {
                  type: "body",
                  parameters: input.templateParams.map((text) => ({
                    type: "text",
                    text,
                  })),
                },
              ]
            : undefined,
        },
      }
    : {
        messaging_product: "whatsapp",
        to: input.toE164,
        type: "text",
        text: { body: input.body },
      };

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = (await res.json().catch(() => ({}))) as {
      messages?: { id?: string }[];
      error?: { message?: string };
    };

    if (!res.ok) {
      return {
        ok: false,
        code: "SEND_ERROR",
        error:
          data.error?.message ||
          `WhatsApp API HTTP ${res.status}`,
      };
    }

    return {
      ok: true,
      messageId: data.messages?.[0]?.id || "wa-ok",
    };
  } catch (err) {
    return {
      ok: false,
      code: "SEND_ERROR",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
