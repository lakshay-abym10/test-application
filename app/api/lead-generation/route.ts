import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  AUTH_COOKIE_NAME,
  findUserById,
  getUserIdFromSessionToken,
} from "@/lib/auth";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONSENT_SUBMIT_URL =
  "https://da-uat-cm-api.dev-demo.in/api/v1/server/transaction/verify";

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

  if (
    typeof payload !== "object" ||
    payload === null ||
    Array.isArray(payload)
  ) {
    return NextResponse.json(
      { error: "Request body must be an object." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const fields = payload as Record<string, unknown>;
  const { name, username, email } = fields;
  const transactionID = fields.transactionID ?? fields.transactionId;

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
  const consentPayload = {
    transactionId: normalizedTransactionID,
    referenceId: user?.email ?? normalizedEmail,
    triggerKey: "lead_generation",
    referenceIdFlag: { email: user?.email ?? normalizedEmail },
    referenceInfo: { email: user?.email ?? normalizedEmail, "name" : normalizedName },
  };

  let consentResponse: Response;
  try {
    consentResponse = await fetch(CONSENT_SUBMIT_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(consentPayload),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch (error) {
    console.error("Digital Anumati consent submission failed.", error);
    return NextResponse.json(
      { error: "Unable to reach the consent service. Please try again." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!consentResponse.ok) {
    return NextResponse.json(
      { error: "The consent service rejected this submission." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    { success: true },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
