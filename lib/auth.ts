import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { writeJsonFileAtomic } from "@/lib/json-store";

export const AUTH_COOKIE_NAME = "lead_gen_auth";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7;

export type LeadUser = {
  userId: string;
  email: string;
  password: string | null;
  referenceId: string | null;
};

const USERS_FILE_PATH = join(process.cwd(), "data", "users.json");
const SCRYPT_HASH_PATTERN = /^scrypt\$([a-f0-9]{32})\$([a-f0-9]{128})$/i;

export function getUsers(): readonly LeadUser[] {
  const users: unknown = JSON.parse(readFileSync(USERS_FILE_PATH, "utf8"));
  if (
    !Array.isArray(users) ||
    !users.every(
      (user): user is LeadUser =>
        typeof user === "object" &&
        user !== null &&
        typeof user.userId === "string" &&
        typeof user.email === "string" &&
        (typeof user.password === "string" || user.password === null) &&
        (typeof user.referenceId === "string" || user.referenceId === null),
    )
  ) {
    throw new Error("The user data file has an invalid format.");
  }

  return users;
}

export function upsertLeadUser(email: string, referenceId: string): LeadUser {
  const normalizedEmail = email.trim().toLowerCase();
  const users = [...getUsers()];
  const existingIndex = users.findIndex(
    (user) => user.email.toLowerCase() === normalizedEmail,
  );
  const user: LeadUser =
    existingIndex >= 0
      ? { ...users[existingIndex], referenceId }
      : {
          userId: `lead-${randomUUID()}`,
          email: normalizedEmail,
          password: null,
          referenceId,
        };

  if (existingIndex >= 0) {
    users[existingIndex] = user;
  } else {
    users.push(user);
  }

  writeJsonFileAtomic(USERS_FILE_PATH, users);

  return user;
}

export function createUserAccount(
  email: string,
  password: string,
): LeadUser | null {
  const normalizedEmail = email.trim().toLowerCase();
  const users = [...getUsers()];
  const existingIndex = users.findIndex(
    (user) => user.email.toLowerCase() === normalizedEmail,
  );
  const existingUser =
    existingIndex >= 0 ? users[existingIndex] : undefined;
  if (existingUser && existingUser.password !== null) {
    return null;
  }

  const user: LeadUser = existingUser
    ? { ...existingUser, password: hashPassword(password) }
    : {
        userId: `user-${randomUUID()}`,
        email: normalizedEmail,
        password: hashPassword(password),
        referenceId: null,
      };

  if (existingIndex >= 0) {
    users[existingIndex] = user;
  } else {
    users.push(user);
  }
  writeJsonFileAtomic(USERS_FILE_PATH, users);

  return user;
}

export function deleteLeadUsersByReferenceId(referenceId: string): number {
  const normalizedReferenceId = referenceId.trim().toLowerCase();
  const users = [...getUsers()];
  const remainingUsers = users.filter(
    (user) =>
      user.referenceId?.toLowerCase() !== normalizedReferenceId,
  );
  const deletedCount = users.length - remainingUsers.length;

  if (deletedCount > 0) {
    writeJsonFileAtomic(USERS_FILE_PATH, remainingUsers);
  }

  return deletedCount;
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

function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

function verifyPassword(password: string, storedPassword: string): boolean {
  if (storedPassword.startsWith("scrypt$")) {
    const match = SCRYPT_HASH_PATTERN.exec(storedPassword);
    if (!match) {
      return false;
    }

    const salt = Buffer.from(match[1], "hex");
    const expectedHash = Buffer.from(match[2], "hex");
    const actualHash = scryptSync(password, salt, expectedHash.length);
    return timingSafeEqual(actualHash, expectedHash);
  }

  return safeCompare(password, storedPassword);
}

export function verifyCredentials(
  email: string,
  password: string,
  users: readonly LeadUser[],
): LeadUser | null {
  let match: LeadUser | null = null;
  const normalizedEmail = email.trim().toLowerCase();

  if (password.length > 128) {
    return null;
  }

  for (const user of users) {
    const emailMatches = safeCompare(normalizedEmail, user.email);
    const passwordMatches =
      user.password !== null && verifyPassword(password, user.password);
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

export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    maxAge: SESSION_MAX_AGE_SECONDS,
    path: "/",
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
  };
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
