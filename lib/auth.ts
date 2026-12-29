import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const AUTH_COOKIE_NAME = "goodleads-session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export type AuthConfig = {
  email: string;
  password: string;
  secret: string;
};

export function getAuthConfig(): AuthConfig | null {
  const email = process.env.LEAD_LOGIN_EMAIL;
  const password = process.env.LEAD_LOGIN_PASSWORD;
  const secret = process.env.AUTH_SECRET;

  if (!email?.trim() || !password?.trim() || !secret?.trim()) {
    return null;
  }

  return { email: email.trim(), password, secret };
}

function safeCompare(left: string, right: string): boolean {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

export function verifyCredentials(
  email: string,
  password: string,
  config: AuthConfig,
): boolean {
  const emailMatches = safeCompare(
    email.trim().toLowerCase(),
    config.email.toLowerCase(),
  );
  const passwordMatches = safeCompare(password, config.password);

  return emailMatches && passwordMatches;
}

export function createSessionToken(secret: string): string {
  const expiresAt = String(
    Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  );
  const signature = createHmac("sha256", secret)
    .update(expiresAt)
    .digest("base64url");

  return `${expiresAt}.${signature}`;
}

export function isValidSessionToken(
  token: string | undefined,
  secret: string,
): boolean {
  if (!token) {
    return false;
  }

  const [expiresAtValue, signature, ...extraParts] = token.split(".");
  if (
    !expiresAtValue ||
    !signature ||
    extraParts.length > 0 ||
    !/^\d+$/.test(expiresAtValue)
  ) {
    return false;
  }

  const expiresAt = Number(expiresAtValue);
  const now = Math.floor(Date.now() / 1000);
  if (
    !Number.isSafeInteger(expiresAt) ||
    expiresAt <= now ||
    expiresAt > now + SESSION_MAX_AGE_SECONDS
  ) {
    return false;
  }

  const expectedSignature = createHmac("sha256", secret)
    .update(expiresAtValue)
    .digest("base64url");

  return safeCompare(signature, expectedSignature);
}
