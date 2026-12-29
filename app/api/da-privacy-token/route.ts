import { NextResponse } from "next/server";
import crypto from "crypto";

// --- Digital Anumati Privacy Center config ---
const APPLICATION_ID = "058404e3-63d8-435e-b220-bdd6a08b0b14";
const SIGNING_SECRET = process.env.SIGNING_KEY!;

function base64url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function createPrivacyToken(referenceId: string): string {
  const body = base64url(
    JSON.stringify({
      ref: referenceId,
      app: APPLICATION_ID,
      exp: Math.floor(Date.now() / 1000) + 3600,
    }),
  );
  const signature = base64url(
    crypto.createHmac("sha256", SIGNING_SECRET).update(body).digest(),
  );
  return `${body}.${signature}`;
}

// EDIT THIS: return the logged-in user's referenceId from your own session/auth.
async function getReferenceId(): Promise<string | null> {
  return null;
}

export async function GET() {
  const referenceId = await getReferenceId();
  if (!referenceId) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  return NextResponse.json({ token: createPrivacyToken(referenceId) });
}
