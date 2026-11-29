import { prisma } from "@/lib/prisma";
import { notifyUser } from "@/lib/notifications";
import { logAuditEvent } from "@/lib/audit";
import { sendEmailSmtp } from "./providers/email-smtp";
import { sendWhatsAppCloud } from "./providers/whatsapp-cloud";
import {
  claimPendingJobs,
  completeJob,
  failJob,
  type JobPayload,
} from "./queue";
import type { NotificationType } from "@prisma/client";

export async function processOutboundJobs(limit = 20): Promise<{
  processed: number;
  sent: number;
  failed: number;
}> {
  const jobs = await claimPendingJobs(limit);
  let sent = 0;
  let failed = 0;

  for (const job of jobs) {
    let payload: JobPayload;
    try {
      payload = JSON.parse(job.payloadJson) as JobPayload;
    } catch {
      await failJob(job.id, "Payload JSON invalide", {
        retry: false,
        attempts: job.attempts,
        maxAttempts: job.maxAttempts,
      });
      failed += 1;
      continue;
    }

    try {
      const result = await dispatchOne(payload);

      if (result.ok) {
        await prisma.communicationLog.update({
          where: { id: payload.logId },
          data: {
            status: "SENT",
            providerMessageId: result.messageId,
            sentAt: new Date(),
            error: null,
          },
        });
        await completeJob(job.id);
        sent += 1;
      } else {
        const status =
          result.code === "PENDING_CONFIG" ? "PENDING_CONFIG" : "FAILED";
        await prisma.communicationLog.update({
          where: { id: payload.logId },
          data: { status, error: result.error },
        });
        await failJob(job.id, result.error, {
          retry: result.code !== "PENDING_CONFIG",
          attempts: job.attempts,
          maxAttempts: job.maxAttempts,
        });
        failed += 1;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await prisma.communicationLog
        .update({
          where: { id: payload.logId },
          data: { status: "FAILED", error: message },
        })
        .catch(() => undefined);
      await failJob(job.id, message, {
        attempts: job.attempts,
        maxAttempts: job.maxAttempts,
      });
      failed += 1;
    }
  }

  return { processed: jobs.length, sent, failed };
}

async function dispatchOne(
  payload: JobPayload
): Promise<{ ok: true; messageId: string } | { ok: false; code: "PENDING_CONFIG" | "SEND_ERROR"; error: string }> {
  if (payload.channel === "EMAIL") {
    return sendEmailSmtp({
      to: payload.to,
      subject: payload.subject || "(sans objet)",
      text: payload.body,
    });
  }

  if (payload.channel === "WHATSAPP") {
    return sendWhatsAppCloud({
      toE164: payload.to,
      body: payload.body,
      templateName: payload.whatsappTemplateName,
    });
  }

  if (payload.channel === "IN_APP") {
    if (!payload.userIdForInApp) {
      return {
        ok: false,
        code: "SEND_ERROR",
        error: "Aucun userId pour notification in-app",
      };
    }
    await notifyUser({
      schoolId: payload.schoolId,
      userId: payload.userIdForInApp,
      type: (payload.notificationType as NotificationType) || "GENERAL",
      title: payload.subject || "Message",
      message: payload.body,
    });
    return { ok: true, messageId: `inapp-${payload.userIdForInApp}` };
  }

  return { ok: false, code: "SEND_ERROR", error: `Canal inconnu: ${payload.channel}` };
}

export async function auditCommsSend(params: {
  schoolId: string;
  userId?: string | null;
  userName?: string | null;
  userRole?: string | null;
  details: string;
  resourceId?: string;
}) {
  await logAuditEvent({
    schoolId: params.schoolId,
    userId: params.userId,
    userName: params.userName,
    userRole: params.userRole,
    action: "COMMS_SEND",
    resourceType: "COMMUNICATION",
    resourceId: params.resourceId,
    details: params.details,
  });
}
