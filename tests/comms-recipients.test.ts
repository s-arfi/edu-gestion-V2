import { describe, expect, it } from "vitest";
import {
  categorizeByChannel,
  filterSendable,
} from "../src/lib/comms/recipient-selection";
import type { ContactRecipient } from "../src/lib/comms/types";

function contact(partial: Partial<ContactRecipient>): ContactRecipient {
  return {
    kind: "STUDENT",
    studentId: "s1",
    studentName: "Amina",
    hasEmail: false,
    hasWhatsApp: false,
    optOut: false,
    phoneInvalid: false,
    ...partial,
  };
}

describe("recipient selection rules", () => {
  const sample = [
    contact({ studentId: "1", hasEmail: true, hasWhatsApp: false }),
    contact({ studentId: "2", hasEmail: false, hasWhatsApp: true }),
    contact({ studentId: "3", hasEmail: true, hasWhatsApp: true }),
    contact({ studentId: "4", hasEmail: false, hasWhatsApp: false }),
    contact({ studentId: "5", hasEmail: true, optOut: true }),
  ];

  it("catégorise email / whatsapp / both / missing", () => {
    const cats = categorizeByChannel(sample);
    expect(cats.emailOnly).toHaveLength(2); // includes opt-out email-only
    expect(cats.whatsappOnly).toHaveLength(1);
    expect(cats.both).toHaveLength(1);
    expect(cats.missing).toHaveLength(1);
  });

  it("filtre les destinataires envoyables et exclut opt-out", () => {
    expect(filterSendable(sample, "EMAIL")).toHaveLength(2);
    expect(filterSendable(sample, "WHATSAPP")).toHaveLength(2);
    expect(filterSendable(sample, "MULTI")).toHaveLength(3);
  });
});
