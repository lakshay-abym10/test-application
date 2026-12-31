import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  AUTH_COOKIE_NAME,
  findUserById,
  getUserIdFromSessionToken,
  upsertLeadUser,
} from "@/lib/auth";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BASE_URL = "https://da-uat-cm-api.dev-demo.in";
const VERIFY_TRANSACTION_PATH = "/api/v1/server/transaction/verify";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!isRecord(payload)) {
    return NextResponse.json(
      { error: "Request body must be an object." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { name, username, email } = payload;
  const transactionID = payload.transactionID ?? payload.transactionId;

  if (
    typeof name !== "string" ||
    typeof username !== "string" ||
    typeof email !== "string" ||
    typeof transactionID !== "string"
  ) {
    return NextResponse.json(
      { error: "Name, username, email, and transactionID are required." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const normalizedName = name.trim();
  const normalizedUsername = username.trim();
  const normalizedEmail = email.trim();
  const normalizedTransactionID = transactionID.trim();
  if (
    !normalizedName ||
    normalizedName.length > 120 ||
    !normalizedUsername ||
    normalizedUsername.length > 64 ||
    !EMAIL_PATTERN.test(normalizedEmail) ||
    normalizedEmail.length > 254 ||
    !normalizedTransactionID ||
    normalizedTransactionID.length > 512 ||
    /[\u0000-\u001f\u007f]/.test(normalizedTransactionID)
  ) {
    return NextResponse.json(
      { error: "One or more submitted fields are invalid." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const cookieStore = await cookies();
  const userId = getUserIdFromSessionToken(
    cookieStore.get(AUTH_COOKIE_NAME)?.value,
  );
  const user = userId ? findUserById(userId) : null;
  const referenceEmail = user?.email ?? normalizedEmail;
  const verificationPayload = {
    transactionId: normalizedTransactionID,
    referenceId: referenceEmail,
    referenceIdFlag: "email",
    referenceInfo: { email: referenceEmail, name: normalizedName },
  };
  const apiKey = process.env.SERVER_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "Transaction verification is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  let endpoint: URL;
  try {
    const baseUrl = process.env.DA_API_BASE_URL?.trim() || BASE_URL;
    endpoint = new URL(VERIFY_TRANSACTION_PATH, baseUrl);
    if (endpoint.protocol !== "https:") {
      throw new Error("The transaction verification URL must use HTTPS.");
    }
  } catch {
    return NextResponse.json(
      { error: "Transaction verification is not configured correctly." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  let verificationResponse: Response;
  try {
    verificationResponse = await fetch(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify(verificationPayload),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error("Digital Anumati transaction verification failed.", error);
    return NextResponse.json(
      { error: "Unable to reach the transaction verification service." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!verificationResponse.ok) {
    console.error("Digital Anumati rejected the transaction verification request.", {
      statusCode: verificationResponse.status,
      statusText: verificationResponse.statusText,
    });
    return NextResponse.json(
      { error: "The transaction verification service rejected this request." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  let verification: unknown;
  try {
    verification = await verificationResponse.json();
  } catch {
    console.error("Digital Anumati returned invalid JSON for transaction verification.", {
      statusCode: verificationResponse.status,
    });
    return NextResponse.json(
      { error: "The transaction verification service returned an invalid response." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!isRecord(verification) || verification.success !== true) {
    console.error("Digital Anumati returned an invalid transaction verification response.", {
      statusCode: verificationResponse.status,
    });
    return NextResponse.json(
      { error: "The transaction verification service returned an invalid response." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!isRecord(verification.data)) {
    console.error("Digital Anumati returned an invalid transaction verification response.", {
      statusCode: verificationResponse.status,
    });
    return NextResponse.json(
      { error: "The transaction verification service returned an invalid response." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  const result = verification.data;
  if (result.verified !== true || result.valid !== true) {
    return NextResponse.json(
      { error: "The consent transaction is not valid or verified." },
      { status: 422, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    upsertLeadUser(referenceEmail, referenceEmail);
  } catch (error) {
    console.error("Unable to save the verified lead user.", error);
    return NextResponse.json(
      { error: "The lead was verified but could not be saved." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { success: true, data: { verified: true, valid: true } },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
