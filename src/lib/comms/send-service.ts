import { prisma } from "@/lib/prisma";
import type { CommsChannel } from "@prisma/client";
import { fullName } from "@/lib/utils";
import { isValidEmail, normalizePhoneE164 } from "./phone";
import { renderTemplate } from "./template-renderer";
import { enqueueOutboundJob, triggerCommsWorker, type JobPayload } from "./queue";
import type { ContactRecipient, TemplateVariables } from "./types";
import { auditCommsSend } from "./dispatcher";

export type SendTarget = {
  kind: "STUDENT" | "PARENT";
  studentId: string;
  parentId?: string;
  channels: Array<"EMAIL" | "WHATSAPP" | "IN_APP">;
};

async function resolveAddress(params: {
  channel: "EMAIL" | "WHATSAPP" | "IN_APP";
  studentId: string;
  parentId?: string;
}): Promise<{
  address: string;
  recipientName: string;
  userIdForInApp?: string | null;
  optOut: boolean;
} | null> {
  if (params.parentId) {
    const parent = await prisma.parent.findUnique({ where: { id: params.parentId } });
    if (!parent) return null;
    if (parent.commsOptOut) {
      return { address: "", recipientName: fullName(parent.firstName, parent.lastName), optOut: true };
    }
    if (params.channel === "EMAIL") {
      if (!isValidEmail(parent.email)) return null;
      return { address: parent.email!.trim(), recipientName: fullName(parent.firstName, parent.lastName), optOut: false, userIdForInApp: parent.userId };
    }
    if (params.channel === "WHATSAPP") {
      if (!parent.whatsappOptIn || parent.phoneInvalid) return null;
      const phone = normalizePhoneE164(parent.phone);
      if (!phone) return null;
      return { address: phone, recipientName: fullName(parent.firstName, parent.lastName), optOut: false };
    }
    if (!parent.userId) return null;
    return {
      address: parent.userId,
      recipientName: fullName(parent.firstName, parent.lastName),
      optOut: false,
      userIdForInApp: parent.userId,
    };
  }

  const student = await prisma.student.findUnique({ where: { id: params.studentId } });
  if (!student) return null;
  if (student.commsOptOut) {
    return { address: "", recipientName: fullName(student.firstName, student.lastName), optOut: true };
  }
  if (params.channel === "EMAIL") {
    if (!isValidEmail(student.email)) return null;
    return { address: student.email!.trim(), recipientName: fullName(student.firstName, student.lastName), optOut: false, userIdForInApp: student.userId };
  }
  if (params.channel === "WHATSAPP") {
    if (student.phoneInvalid) return null;
    const phone = normalizePhoneE164(student.phone);
    if (!phone) return null;
    return { address: phone, recipientName: fullName(student.firstName, student.lastName), optOut: false };
  }
  if (!student.userId) return null;
  return {
    address: student.userId,
    recipientName: fullName(student.firstName, student.lastName),
    optOut: false,
    userIdForInApp: student.userId,
  };
}

export async function enqueueCampaignMessages(params: {
  schoolId: string;
  createdById?: string | null;
  createdByName?: string | null;
  createdByRole?: string | null;
  channel: CommsChannel;
  templateId?: string | null;
  templateKey?: string | null;
  subject: string;
  body: string;
  whatsappTemplateName?: string | null;
  variablesByStudent?: Record<string, TemplateVariables>;
  defaultVariables?: TemplateVariables;
  targets: SendTarget[];
  audienceMeta: Record<string, unknown>;
  notificationType?: string;
  idempotencyPrefix?: string;
}): Promise<{ campaignId: string; queued: number; skipped: number }> {
  let templateId = params.templateId || null;
  let whatsappTemplateName = params.whatsappTemplateName || null;

  if (!templateId && params.templateKey) {
    const tpl = await prisma.messageTemplate.findUnique({
      where: {
        schoolId_key: { schoolId: params.schoolId, key: params.templateKey },
      },
    });
    if (tpl) {
      templateId = tpl.id;
      whatsappTemplateName = whatsappTemplateName || tpl.whatsappTemplateName;
    }
  }

  const campaign = await prisma.communicationCampaign.create({
    data: {
      schoolId: params.schoolId,
      createdById: params.createdById || null,
      templateId,
      channel: params.channel,
      subject: params.subject,
      body: params.body,
      audienceJson: JSON.stringify(params.audienceMeta),
      recipientCount: 0,
      status: "QUEUED",
    },
  });

  let queued = 0;
  let skipped = 0;

  const channels: Array<"EMAIL" | "WHATSAPP" | "IN_APP"> =
    params.channel === "MULTI"
      ? ["EMAIL", "WHATSAPP"]
      : params.channel === "EMAIL"
        ? ["EMAIL"]
        : params.channel === "WHATSAPP"
          ? ["WHATSAPP"]
          : ["IN_APP"];

  for (const target of params.targets) {
    const vars = {
      ...(params.defaultVariables || {}),
      ...(params.variablesByStudent?.[target.studentId] || {}),
    };
    const subject = renderTemplate(params.subject, vars);
    const body = renderTemplate(params.body, vars);
    const useChannels = target.channels?.length ? target.channels : channels;

    for (const channel of useChannels) {
      const resolved = await resolveAddress({
        channel,
        studentId: target.studentId,
        parentId: target.parentId,
      });

      if (!resolved || resolved.optOut || !resolved.address) {
        skipped += 1;
        continue;
      }

      const idempotencyKey = [
        params.idempotencyPrefix || `campaign:${campaign.id}`,
        target.kind,
        target.parentId || target.studentId,
        channel,
      ].join(":");

      try {
        const log = await prisma.communicationLog.create({
          data: {
            schoolId: params.schoolId,
            campaignId: campaign.id,
            templateId,
            studentId: target.studentId,
            parentId: target.parentId || null,
            channel,
            recipientType: target.kind,
            recipientName: resolved.recipientName,
            recipientAddress: resolved.address,
            subject,
            body,
            status: "QUEUED",
            idempotencyKey,
          },
        });

        const payload: JobPayload = {
          logId: log.id,
          channel,
          to: resolved.address,
          subject,
          body,
          whatsappTemplateName,
          userIdForInApp: resolved.userIdForInApp,
          notificationType: params.notificationType || "GENERAL",
          schoolId: params.schoolId,
        };

        await enqueueOutboundJob({
          schoolId: params.schoolId,
          campaignId: campaign.id,
          logId: log.id,
          payload,
        });
        queued += 1;
      } catch (err: unknown) {
        // Unique idempotency → skip duplicate
        const message = err instanceof Error ? err.message : String(err);
        if (message.includes("Unique constraint") || message.includes("idempotencyKey")) {
          skipped += 1;
          continue;
        }
        throw err;
      }
    }
  }

  await prisma.communicationCampaign.update({
    where: { id: campaign.id },
    data: {
      recipientCount: queued,
      status: queued === 0 ? "COMPLETED" : "QUEUED",
      completedAt: queued === 0 ? new Date() : null,
    },
  });

  await auditCommsSend({
    schoolId: params.schoolId,
    userId: params.createdById,
    userName: params.createdByName,
    userRole: params.createdByRole,
    resourceId: campaign.id,
    details: `Campagne ${params.channel}: ${queued} enfilé(s), ${skipped} ignoré(s)`,
  });

  triggerCommsWorker();

  return { campaignId: campaign.id, queued, skipped };
}

export function contactsToTargets(
  contacts: ContactRecipient[],
  channel: CommsChannel
): SendTarget[] {
  const channels: Array<"EMAIL" | "WHATSAPP" | "IN_APP"> =
    channel === "EMAIL"
      ? ["EMAIL"]
      : channel === "WHATSAPP"
        ? ["WHATSAPP"]
        : channel === "IN_APP"
          ? ["IN_APP"]
          : ["EMAIL", "WHATSAPP"];

  return contacts
    .filter((c) => !c.optOut)
    .map((c) => ({
      kind: c.kind,
      studentId: c.studentId,
      parentId: c.parentId,
      channels: channels.filter((ch) => {
        if (ch === "EMAIL") return c.hasEmail;
        if (ch === "WHATSAPP") return c.hasWhatsApp;
        return true;
      }),
    }))
    .filter((t) => t.channels.length > 0);
}

export async function retryFailedLog(params: {
  schoolId: string;
  logId: string;
  userId?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const log = await prisma.communicationLog.findFirst({
    where: { id: params.logId, schoolId: params.schoolId },
  });
  if (!log) return { ok: false, error: "Log introuvable" };
  if (log.status !== "FAILED" && log.status !== "PENDING_CONFIG") {
    return { ok: false, error: "Seuls les envois échoués peuvent être relancés" };
  }

  // New idempotency for retry attempt while keeping history of previous failure
  const retryKey = `${log.idempotencyKey}:retry:${Date.now()}`;

  const newLog = await prisma.communicationLog.create({
    data: {
      schoolId: log.schoolId,
      campaignId: log.campaignId,
      templateId: log.templateId,
      studentId: log.studentId,
      parentId: log.parentId,
      channel: log.channel,
      recipientType: log.recipientType,
      recipientName: log.recipientName,
      recipientAddress: log.recipientAddress,
      subject: log.subject,
      body: log.body,
      status: "QUEUED",
      idempotencyKey: retryKey,
    },
  });

  const template = log.templateId
    ? await prisma.messageTemplate.findUnique({ where: { id: log.templateId } })
    : null;

  if (log.channel === "MULTI") {
    return { ok: false, error: "Canal MULTI invalide sur un log unitaire" };
  }

  await enqueueOutboundJob({
    schoolId: log.schoolId,
    campaignId: log.campaignId,
    logId: newLog.id,
    payload: {
      logId: newLog.id,
      channel: log.channel as "EMAIL" | "WHATSAPP" | "IN_APP",
      to: log.recipientAddress,
      subject: log.subject || undefined,
      body: log.body,
      whatsappTemplateName: template?.whatsappTemplateName,
      schoolId: log.schoolId,
      userIdForInApp: log.channel === "IN_APP" ? log.recipientAddress : null,
    },
  });

  await auditCommsSend({
    schoolId: params.schoolId,
    userId: params.userId,
    resourceId: newLog.id,
    details: `Relance log ${log.id} → ${newLog.id}`,
  });

  triggerCommsWorker();
  return { ok: true };
}
