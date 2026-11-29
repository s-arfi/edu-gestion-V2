import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { sendEmailSmtp, isSmtpConfigured } from "../src/lib/comms/providers/email-smtp";
import {
  sendWhatsAppCloud,
  isWhatsAppConfigured,
} from "../src/lib/comms/providers/whatsapp-cloud";

describe("providers without credentials", () => {
  const prev = { ...process.env };

  beforeEach(() => {
    delete process.env.SMTP_HOST;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    delete process.env.WHATSAPP_TOKEN;
    delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  });

  afterEach(() => {
    process.env = { ...prev };
  });

  it("ne simule pas un succès e-mail sans SMTP", async () => {
    expect(isSmtpConfigured()).toBe(false);
    const res = await sendEmailSmtp({
      to: "a@b.com",
      subject: "Test",
      text: "Hello",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("PENDING_CONFIG");
  });

  it("ne simule pas un succès WhatsApp sans token", async () => {
    expect(isWhatsAppConfigured()).toBe(false);
    const res = await sendWhatsAppCloud({
      toE164: "212612345678",
      body: "Hello",
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe("PENDING_CONFIG");
  });
});
