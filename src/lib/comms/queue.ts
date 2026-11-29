import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

export type JobPayload = {
  logId: string;
  channel: "EMAIL" | "WHATSAPP" | "IN_APP";
  to: string;
  subject?: string;
  body: string;
  whatsappTemplateName?: string | null;
  userIdForInApp?: string | null;
  notificationType?: string;
  schoolId: string;
};

export async function enqueueOutboundJob(params: {
  schoolId: string;
  campaignId?: string | null;
  logId: string;
  payload: JobPayload;
  runAt?: Date;
}) {
  return prisma.outboundMessageJob.create({
    data: {
      schoolId: params.schoolId,
      campaignId: params.campaignId || null,
      logId: params.logId,
      payloadJson: JSON.stringify(params.payload),
      status: "PENDING",
      runAt: params.runAt || new Date(),
    },
  });
}

/**
 * Claim pending jobs using FOR UPDATE SKIP LOCKED when on PostgreSQL.
 */
export async function claimPendingJobs(limit = 20) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const rows = await tx.$queryRaw<
      { id: string }[]
    >`SELECT id FROM "OutboundMessageJob"
      WHERE status = 'PENDING' AND "runAt" <= ${now}
      ORDER BY "runAt" ASC
      LIMIT ${limit}
      FOR UPDATE SKIP LOCKED`;

    if (!rows.length) return [];

    const ids = rows.map((r) => r.id);
    for (const id of ids) {
      await tx.outboundMessageJob.update({
        where: { id },
        data: {
          status: "PROCESSING",
          lockedAt: now,
          attempts: { increment: 1 },
        },
      });
    }

    return tx.outboundMessageJob.findMany({
      where: { id: { in: ids } },
      include: { log: true },
    });
  });
}

export async function completeJob(jobId: string) {
  return prisma.outboundMessageJob.update({
    where: { id: jobId },
    data: { status: "COMPLETED", lockedAt: null, lastError: null },
  });
}

export async function failJob(
  jobId: string,
  error: string,
  opts?: { retry?: boolean; maxAttempts?: number; attempts?: number }
) {
  const attempts = opts?.attempts ?? 1;
  const maxAttempts = opts?.maxAttempts ?? 5;
  const shouldRetry = opts?.retry !== false && attempts < maxAttempts;

  if (shouldRetry) {
    const delayMs = Math.min(60_000, 2 ** Math.min(attempts, 6) * 1000);
    return prisma.outboundMessageJob.update({
      where: { id: jobId },
      data: {
        status: "PENDING",
        lockedAt: null,
        lastError: error,
        runAt: new Date(Date.now() + delayMs),
      },
    });
  }

  return prisma.outboundMessageJob.update({
    where: { id: jobId },
    data: {
      status: "FAILED",
      lockedAt: null,
      lastError: error,
    },
  });
}

export async function triggerCommsWorker(): Promise<void> {
  const base = process.env.APP_BASE_URL || "http://localhost:3000";
  const secret = process.env.COMMS_WORKER_SECRET;
  if (!secret) return;

  // Fire-and-forget — do not await in request path beyond microtask
  void fetch(`${base}/api/internal/comms-worker`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ limit: 25 }),
  }).catch((err) => {
    console.error("[comms-worker trigger]", err);
  });
}

export type ClaimedJob = Prisma.OutboundMessageJobGetPayload<{
  include: { log: true };
}>;
