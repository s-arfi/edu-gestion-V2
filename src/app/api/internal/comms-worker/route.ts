import { NextResponse } from "next/server";
import { processOutboundJobs } from "@/lib/comms/dispatcher";

export async function POST(request: Request) {
  const auth = request.headers.get("authorization") || "";
  const secret = process.env.COMMS_WORKER_SECRET;
  if (!secret || auth !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let limit = 25;
  try {
    const body = await request.json();
    if (body?.limit && Number.isFinite(Number(body.limit))) {
      limit = Math.min(100, Math.max(1, Number(body.limit)));
    }
  } catch {
    // empty body ok
  }

  const result = await processOutboundJobs(limit);
  return NextResponse.json(result);
}

export async function GET(request: Request) {
  return POST(request);
}
