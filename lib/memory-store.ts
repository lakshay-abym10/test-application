import initialConsents from "@/data/consents.json";
import initialUsers from "@/data/users.json";

export const MAX_MEMORY_RECORDS = 20;

export type UserRecord = {
  userId: string;
  email: string;
  password: string | null;
  referenceId: string | null;
};

export type ConsentStatus = "created" | "withdrawn" | "expired" | "granted";

export type ConsentRecord = {
  referenceId: string;
  transactionId: string | null;
  status: ConsentStatus;
  updatedAt: string;
};

type InMemoryStore = {
  users: UserRecord[];
  consents: ConsentRecord[];
};

declare global {
  var __goodleadsMemoryStore: InMemoryStore | undefined;
}

const CONSENT_STATUSES = new Set<ConsentStatus>([
  "created",
  "withdrawn",
  "expired",
  "granted",
]);

function isUserRecord(value: unknown): value is UserRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    "userId" in value &&
    typeof value.userId === "string" &&
    "email" in value &&
    typeof value.email === "string" &&
    "password" in value &&
    (typeof value.password === "string" || value.password === null) &&
    "referenceId" in value &&
    (typeof value.referenceId === "string" || value.referenceId === null)
  );
}

function isConsentRecord(value: unknown): value is ConsentRecord {
  return (
    typeof value === "object" &&
    value !== null &&
    "referenceId" in value &&
    typeof value.referenceId === "string" &&
    "transactionId" in value &&
    (typeof value.transactionId === "string" || value.transactionId === null) &&
    "status" in value &&
    typeof value.status === "string" &&
    CONSENT_STATUSES.has(value.status as ConsentStatus) &&
    "updatedAt" in value &&
    typeof value.updatedAt === "string"
  );
}

function loadSeed<T>(
  seed: unknown,
  isRecord: (value: unknown) => value is T,
  label: string,
): T[] {
  if (!Array.isArray(seed) || !seed.every(isRecord)) {
    throw new Error(`The ${label} seed file has an invalid format.`);
  }

  return seed.slice(-MAX_MEMORY_RECORDS);
}

export function getInMemoryStore(): InMemoryStore {
  if (!globalThis.__goodleadsMemoryStore) {
    globalThis.__goodleadsMemoryStore = {
      users: loadSeed(initialUsers, isUserRecord, "user"),
      consents: loadSeed(initialConsents, isConsentRecord, "consent"),
    };
  }

  return globalThis.__goodleadsMemoryStore;
}
