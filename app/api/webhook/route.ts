import { createHash, timingSafeEqual } from "node:crypto";
import { after, NextResponse } from "next/server";
import {
  deleteLeadUsersByReferenceId,
} from "@/lib/auth";
import {
  deleteConsentState,
  resumeProcessing,
  saveConsentReference,
  stopProcessing,
} from "@/lib/consent-store";

const BASE_URL = "https://da-uat-cm-api.dev-demo.in";
const POSTBACK_PATH = "/api/v1/server/consent/action";
const POSTBACK_EVENTS = new Set([
  "consent.withdrawn",
  "consent.expired",
  "data.deleted",
]);

type KnownEventType =
  | "consent.created"
  | "consent.withdrawn"
  | "consent.expired"
  | "consent.expiry.reminder"
  | "consent.granted"
  | "data.deleted";

type WebhookEvent = {
  referenceId: string;
  transactionId?: string;
  purposes: string[];
};

type PostbackAction = {
  type: string;
  result: "success" | "failed";
  remark: string;
};

type PostbackOutcome = {
  status: "processed" | "failed" | "deleted" | "partial" | "skipped";
  risk: "none" | "low" | "medium" | "high" | "critical";
  tags: string[];
  actions: PostbackAction[];
  dataTypes: string[];
  remark: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((entry) => typeof entry === "string");
}

function safeCompare(left: string, right: string): boolean {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

function isKnownEvent(eventType: string): eventType is KnownEventType {
  return [
    "consent.created",
    "consent.withdrawn",
    "consent.expired",
    "consent.expiry.reminder",
    "consent.granted",
    "data.deleted",
  ].includes(eventType);
}

function parseEvent(payload: unknown): WebhookEvent | null {
  if (!isRecord(payload)) {
    return null;
  }

  const { referenceId, transactionId, purposes } = payload;
  if (
    typeof referenceId !== "string" ||
    !referenceId.trim() ||
    referenceId.length > 512 ||
    /[\u0000-\u001f\u007f]/.test(referenceId) ||
    (transactionId !== undefined &&
      (typeof transactionId !== "string" ||
        transactionId.length > 512 ||
        /[\u0000-\u001f\u007f]/.test(transactionId))) ||
    (purposes !== undefined && !isStringArray(purposes))
  ) {
    return null;
  }

  return {
    referenceId: referenceId.trim(),
    ...(typeof transactionId === "string" ? { transactionId } : {}),
    purposes: purposes ?? [],
  };
}

function failedOutcome(): PostbackOutcome {
  return {
    status: "failed",
    risk: "high",
    tags: ["processing_failed"],
    actions: [
      {
        type: "webhook_processing",
        result: "failed",
        remark: "Event processing failed.",
      },
    ],
    dataTypes: [],
    remark: "Event processing failed.",
  };
}

async function sendPostback(
  dispatchId: string,
  event: WebhookEvent,
  eventType: KnownEventType,
  outcome: PostbackOutcome,
): Promise<void> {
  const apiKey = process.env.SERVER_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("Postback API key is not configured.");
  }

  const baseUrl = process.env.DA_API_BASE_URL?.trim() || BASE_URL;
  const endpoint = new URL(POSTBACK_PATH, baseUrl);
  if (endpoint.protocol !== "https:") {
    throw new Error("The postback endpoint must use HTTPS.");
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "x-api-key": apiKey,
    },
    body: JSON.stringify({
      dispatchId,
      referenceId: event.referenceId,
      status: outcome.status,
      completedAt: new Date().toISOString(),
      risk: outcome.risk,
      tags: outcome.tags,
      actions: outcome.actions,
      dataTypes: outcome.dataTypes,
      purposes: event.purposes,
      remark: outcome.remark,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });

  if (response.status === 409) {
    console.info("[DA] Postback was already confirmed.");
    return;
  }

  if (!response.ok) {
    let message = `Postback service returned HTTP ${response.status}.`;
    try {
      const errorBody: unknown = await response.json();
      if (isRecord(errorBody) && typeof errorBody.message === "string") {
        message = `${message} ${errorBody.message}`;
      }
    } catch {
      // Keep the HTTP status as the error when the service body is not JSON.
    }
    console.error(`[DA] ${message}`, await response.text());
    throw new Error(message);
  }

  let result: unknown;
  try {
    result = await response.json();
    console.info("[DA] Postback service response:");
  } catch {
    throw new Error("Postback service returned an invalid JSON response.");
  }

  if (
    !isRecord(result) ||
    result.success !== true ||
    !isRecord(result.data) ||
    result.data.logged !== true ||
    result.data.dispatchId !== dispatchId ||
    result.data.referenceId !== event.referenceId ||
    result.data.eventType !== eventType ||
    result.data.status !== outcome.status ||
    result.data.complianceFlag !== "ok" ||
    result.data.risk !== outcome.risk ||
    !isStringArray(result.data.tags) ||
    typeof result.data.loggedAt !== "string"
  ) {
    throw new Error("Postback service returned an invalid success response.");
  }
  console.info("[DA] Postback service success response");
}

async function processEvent(
  event: WebhookEvent,
  dispatchId: string | null,
  eventType: KnownEventType,
): Promise<void> {
  let outcome: PostbackOutcome | null = null;
  try {
    switch (eventType) {
      case "consent.created":
        if (!event.transactionId) {
          throw new Error("Consent creation event has no transaction ID.");
        }
        saveConsentReference(event.referenceId, event.transactionId);
        console.info("[DA] Consent reference saved.");
        break;
      case "consent.withdrawn":
        stopProcessing(event.referenceId, "withdrawn");
        outcome = {
          status: "processed",
          risk: "none",
          tags: ["processing_stopped"],
          actions: [
            {
              type: "processing_stopped",
              result: "success",
              remark: "Consent state updated to withdrawn.",
            },
          ],
          dataTypes: [],
          remark: "Processing stopped after consent withdrawal.",
        };
        break;
      case "consent.expired":
        stopProcessing(event.referenceId, "expired");
        console.info(
          "[DA] Renewal email action logged; email delivery is not configured.",
        );
        outcome = {
          status: "processed",
          risk: "low",
          tags: ["processing_stopped", "renewal_email_logged"],
          actions: [
            {
              type: "processing_stopped",
              result: "success",
              remark: "Consent state updated to expired.",
            },
            {
              type: "renewal_email_logged",
              result: "success",
              remark: "Renewal email intent logged; no email was sent.",
            },
          ],
          dataTypes: [],
          remark: "Processing stopped; renewal email intent logged.",
        };
        break;
      case "consent.expiry.reminder":
        console.info(
          "[DA] Renewal reminder logged; email delivery is not configured.",
        );
        break;
      case "consent.granted":
        if (!event.transactionId) {
          throw new Error("Consent grant event has no transaction ID.");
        }
        resumeProcessing(event.referenceId, event.transactionId);
        console.info("[DA] Processing resumed after consent grant.");
        break;
      case "data.deleted": {
        const deletedUsers = deleteLeadUsersByReferenceId(event.referenceId);
        const deletedConsent = deleteConsentState(event.referenceId);
        const dataTypes = [
          ...(deletedUsers > 0 ? ["user_records"] : []),
          ...(deletedConsent ? ["consent_state"] : []),
        ];
        outcome = {
          status: "deleted",
          risk: "none",
          tags: dataTypes,
          actions: [
            {
              type: "user_records_deleted",
              result: "success",
              remark: `${deletedUsers} matching user record(s) deleted.`,
            },
            {
              type: "consent_state_deleted",
              result: "success",
              remark: deletedConsent
                ? "Matching consent state deleted."
                : "No matching consent state was stored.",
            },
          ],
          dataTypes,
          remark: `Deleted local data types: ${dataTypes.join(", ") || "none"}.`,
        };
        console.info(
          `[DA] Deleted ${deletedUsers} user record(s) and ${
            deletedConsent ? "consent state" : "no consent state"
          }.`,
        );
        break;
      }
    }
  } catch (error) {
    console.error(`[DA] ${eventType} processing failed.`, error);
    outcome = failedOutcome();
  }

  if (!outcome || !dispatchId) {
    return;
  }

  try {
    await sendPostback(dispatchId, event, eventType, outcome);
  } catch (error) {
    console.error(`[DA] ${eventType} postback failed.`, error);
  }
}

export async function POST(request: Request) {
  const webhookSecret = process.env.DA_WEBHOOK_SECRET?.trim();
  if (process.env.NODE_ENV === "production" && !webhookSecret) {
    return NextResponse.json(
      { error: "Webhook authentication is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (webhookSecret && !safeCompare(request.headers.get("x-da-webhook-secret") ?? "",webhookSecret)) {
    return NextResponse.json(
      { error: "Invalid webhook authentication." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const eventType = request.headers.get("x-da-event")?.trim();
  if (!eventType) {
    return NextResponse.json(
      { error: "Missing x-da-event header." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!isKnownEvent(eventType)) {
    after(() => {
      console.info(`[DA] Ignoring unsupported event type: ${eventType}`);
    });
    return NextResponse.json(
      { received: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const event = parseEvent(payload);
  if (!event || (["consent.created", "consent.granted"].includes(eventType) && !event.transactionId)) {
    return NextResponse.json(
      { error: "Webhook event data is invalid." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const dispatchId = request.headers.get("x-da-dispatch-id")?.trim() || null;
  if (POSTBACK_EVENTS.has(eventType) && !dispatchId) {
    return NextResponse.json(
      { error: "Missing x-da-dispatch-id header." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  after(async () => {
    await processEvent(event, dispatchId, eventType);
  });

  return NextResponse.json(
    { received: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
