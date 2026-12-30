import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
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

function eventTypeForLog(eventType: string | null): string {
  return eventType?.replace(/[^a-zA-Z0-9._-]/g, "").slice(0, 64) || "unknown";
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
  requestId: string,
): Promise<void> {
  console.info("[DA] Postback request started.", {
    requestId,
    eventType,
    status: outcome.status,
  });

  const apiKey = process.env.SERVER_API_KEY?.trim();
  if (!apiKey) {
    console.error("[DA] Postback request cannot be sent: API key is missing.", {
      requestId,
      eventType,
    });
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
    console.info("[DA] Postback was already confirmed.", {
      requestId,
      eventType,
      statusCode: response.status,
    });
    return;
  }

  if (!response.ok) {
    console.error("[DA] Postback service rejected the request.", {
      requestId,
      eventType,
      statusCode: response.status,
    });
    throw new Error(`Postback service returned HTTP ${response.status}.`);
  }

  let result: unknown;
  try {
    result = await response.json();
  } catch {
    console.error("[DA] Postback service returned invalid JSON.", {
      requestId,
      eventType,
      statusCode: response.status,
    });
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
    console.error("[DA] Postback service returned an invalid success response.", {
      requestId,
      eventType,
      statusCode: response.status,
    });
    throw new Error("Postback service returned an invalid success response.");
  }
  console.info("[DA] Postback request succeeded.", {
    requestId,
    eventType,
    statusCode: response.status,
  });
}

async function processEvent(
  event: WebhookEvent,
  dispatchId: string | null,
  eventType: KnownEventType,
  requestId: string,
): Promise<void> {
  console.info("[DA] Event processing started.", { requestId, eventType });
  let outcome: PostbackOutcome | null = null;
  try {
    switch (eventType) {
      case "consent.created":
        if (!event.transactionId) {
          throw new Error("Consent creation event has no transaction ID.");
        }
        saveConsentReference(event.referenceId, event.transactionId);
        console.info("[DA] Consent reference saved.", { requestId, eventType });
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
          { requestId, eventType },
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
          { requestId, eventType },
        );
        break;
      case "consent.granted":
        if (!event.transactionId) {
          throw new Error("Consent grant event has no transaction ID.");
        }
        resumeProcessing(event.referenceId, event.transactionId);
        console.info("[DA] Processing resumed after consent grant.", {
          requestId,
          eventType,
        });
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
          "[DA] Local user data deletion completed.",
          { requestId, eventType, deletedUserCount: deletedUsers, deletedConsent },
        );
        break;
      }
    }
  } catch (error) {
    console.error("[DA] Event processing failed.", {
      requestId,
      eventType,
      error,
    });
    outcome = failedOutcome();
  }

  if (!outcome) {
    console.info("[DA] Event processing completed; no postback is required.", {
      requestId,
      eventType,
    });
    return;
  }
  if (!dispatchId) {
    console.error("[DA] Postback cannot be sent: dispatch ID is missing.", {
      requestId,
      eventType,
    });
    return;
  }

  try {
    await sendPostback(dispatchId, event, eventType, outcome, requestId);
  } catch (error) {
    console.error("[DA] Postback request failed.", {
      requestId,
      eventType,
      error,
    });
  }
  console.info("[DA] Event processing completed.", {
    requestId,
    eventType,
    outcome: outcome.status,
  });
}

export async function POST(request: Request) {
  const requestId = randomUUID();
  console.info("[DA] Webhook request started.", { requestId });
  const eventHeader = request.headers.get("x-da-event");
  const loggedEventType = eventTypeForLog(eventHeader);
  console.info("[DA] Webhook request received.", {
    requestId,
    eventType: loggedEventType,
    dispatchIdPresent: Boolean(request.headers.get("x-da-dispatch-id")),
  });

  const webhookSecret = process.env.DA_WEBHOOK_SECRET?.trim();
  if (process.env.NODE_ENV === "production" && !webhookSecret) {
    console.error("[DA] Webhook rejected: authentication is not configured.", {
      requestId,
    });
    return NextResponse.json(
      { error: "Webhook authentication is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  // if (
  //   webhookSecret &&
  //   !safeCompare(
  //     request.headers.get("x-da-webhook-secret") ?? "",
  //     webhookSecret,
  //   )
  // ) {
  //   console.error("[DA] Webhook rejected: authentication failed.", {
  //     requestId,
  //     eventType: loggedEventType,
  //   });
  //   return NextResponse.json(
  //     { error: "Invalid webhook authentication." },
  //     { status: 401, headers: { "Cache-Control": "no-store" } },
  //   );
  // }

  const eventType = request.headers.get("x-da-event")?.trim();
  if (!eventType) {
    console.error("[DA] Webhook rejected: event type is missing.", { requestId });
    return NextResponse.json(
      { error: "Missing x-da-event header." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    console.error("[DA] Webhook rejected: request body is invalid JSON.", {
      requestId,
      eventType: loggedEventType,
    });
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!isKnownEvent(eventType)) {
    after(() => {
      console.info("[DA] Unsupported event acknowledged and ignored.", {
        requestId,
        eventType: loggedEventType,
      });
    });
    console.info("[DA] Unsupported event acknowledged.", {
      requestId,
      eventType: loggedEventType,
    });
    return NextResponse.json(
      { received: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  const event = parseEvent(payload);
  // if (!event || (["consent.created", "consent.granted"].includes(eventType) && !event.transactionId)) {
  //   console.error("[DA] Webhook rejected: event data is invalid.", {
  //     requestId,
  //     eventType,
  //   });
  //   return NextResponse.json(
  //     { error: "Webhook event data is invalid." },
  //     { status: 400, headers: { "Cache-Control": "no-store" } },
  //   );
  // }

  const dispatchId = request.headers.get("x-da-dispatch-id")?.trim() || null;
  if (
    dispatchId &&
    (dispatchId.length > 512 || /[\u0000-\u001f\u007f]/.test(dispatchId))
  ) {
    console.error("[DA] Webhook rejected: dispatch ID is invalid.", {
      requestId,
      eventType,
    });
    return NextResponse.json(
      { error: "Invalid x-da-dispatch-id header." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (POSTBACK_EVENTS.has(eventType) && !dispatchId) {
    console.error("[DA] Webhook rejected: dispatch ID is missing.", {
      requestId,
      eventType,
    });
    return NextResponse.json(
      { error: "Missing x-da-dispatch-id header." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  console.info("[DA] Webhook accepted for processing.", {
    requestId,
    eventType,
    dispatchIdPresent: Boolean(dispatchId),
  });
  after(async () => {
    await processEvent(event!, dispatchId, eventType, requestId);
  });

  console.info("[DA] Webhook acknowledged.", { requestId, eventType });
  return NextResponse.json(
    { received: true },
    { headers: { "Cache-Control": "no-store" } },
  );
}
