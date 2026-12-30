import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const AUTH_COOKIE_NAME = "lead_gen_auth";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export type LeadUser = {
  userId: string;
  email: string;
  password: string;
  referenceId: string;
};

export const LEAD_USERS: readonly LeadUser[] = [
  {
    userId: "demo-user-1",
    email: "demo@example.com",
    password: "demo123",
    referenceId: "demo@example.com",
  },
];

export function getUsers(): readonly LeadUser[] {
  return LEAD_USERS;
}

export function getAuthSecret(): string | null {
  const secret = process.env.AUTH_SECRET;
  if (secret?.trim()) {
    return secret;
  }

  return process.env.NODE_ENV === "production"
    ? null
    : "local-demo-auth-secret";
}

function safeCompare(left: string, right: string): boolean {
  const leftHash = createHash("sha256").update(left).digest();
  const rightHash = createHash("sha256").update(right).digest();
  return timingSafeEqual(leftHash, rightHash);
}

export function verifyCredentials(
  email: string,
  password: string,
  users: readonly LeadUser[],
): LeadUser | null {
  let match: LeadUser | null = null;
  const normalizedEmail = email.trim().toLowerCase();

  for (const user of users) {
    const emailMatches = safeCompare(normalizedEmail, user.email);
    const passwordMatches = safeCompare(password, user.password);
    if (emailMatches && passwordMatches) {
      match = user;
    }
  }

  return match;
}

export function findUserById(userId: string): LeadUser | null {
  return getUsers().find((user) => user.userId === userId) ?? null;
}

export function createSessionToken(userId: string, secret: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      userId,
      expiresAt: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
    }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

export function getUserIdFromSessionToken(
  token: string | undefined,
): string | null {
  const secret = getAuthSecret();
  if (!secret || !token) {
    return null;
  }

  const [payload, signature, ...extraParts] = token.split(".");
  if (!payload || !signature || extraParts.length > 0) {
    return null;
  }

  const expectedSignature = createHmac("sha256", secret)
    .update(payload)
    .digest("base64url");
  if (!safeCompare(signature, expectedSignature)) {
    return null;
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
  } catch {
    return null;
  }

  if (typeof decoded !== "object" || decoded === null) {
    return null;
  }

  const session = decoded as Record<string, unknown>;
  const now = Math.floor(Date.now() / 1000);
  if (
    typeof session.userId !== "string" ||
    !session.userId ||
    typeof session.expiresAt !== "number" ||
    !Number.isSafeInteger(session.expiresAt) ||
    session.expiresAt <= now ||
    session.expiresAt > now + SESSION_MAX_AGE_SECONDS
  ) {
    return null;
  }

  return session.userId;
}
