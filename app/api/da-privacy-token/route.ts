import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import crypto from "crypto";
import {
  AUTH_COOKIE_NAME,
  findUserById,
  getUserIdFromSessionToken,
} from "@/lib/auth";
import { isConsentProcessingAllowed } from "@/lib/consent-store";

// --- Digital Anumati Privacy Center config ---
const APPLICATION_ID = "058404e3-63d8-435e-b220-bdd6a08b0b14";

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function createPrivacyToken(
  referenceId: string,
  signingSecret: string,
): string {
  const body = base64url(
    JSON.stringify({
      ref: referenceId,
      app: APPLICATION_ID,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  );
  const signature = base64url(
    crypto.createHmac("sha256", signingSecret).update(body).digest(),
  );
  return `${body}.${signature}`;
}

async function getReferenceId(): Promise<string | null> {
  const cookieStore = await cookies();
  const userId = getUserIdFromSessionToken(
    cookieStore.get(AUTH_COOKIE_NAME)?.value,
  );
  if (!userId) {
    return null;
  }

  const referenceId = findUserById(userId)?.referenceId ?? null;
  return referenceId && isConsentProcessingAllowed(referenceId)
    ? referenceId
    : null;
}

export async function GET() {
  const referenceId = await getReferenceId();
  if (!referenceId) {
    return NextResponse.json(
      { error: "Not authenticated" },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const signingSecret =
    process.env.SIGNING_KEY ??
    (process.env.NODE_ENV === "production"
      ? undefined
      : "local-demo-signing-secret");
  if (!signingSecret) {
    return NextResponse.json(
      { error: "Privacy token signing is not configured." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json({
    token: createPrivacyToken(referenceId, signingSecret),
  }, { headers: { "Cache-Control": "no-store" } });
}
