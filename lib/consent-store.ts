import { readFileSync } from "node:fs";
import { join } from "node:path";
import { writeJsonFileAtomic } from "@/lib/json-store";

export type ConsentStatus = "created" | "withdrawn" | "expired" | "granted";

type ConsentRecord = {
  referenceId: string;
  transactionId: string | null;
  status: ConsentStatus;
  updatedAt: string;
};

const CONSENTS_FILE_PATH = join(process.cwd(), "data", "consents.json");
const CONSENT_STATUSES = new Set<ConsentStatus>([
  "created",
  "withdrawn",
  "expired",
  "granted",
]);

function readConsentRecords(): ConsentRecord[] {
  const records: unknown = JSON.parse(
    readFileSync(CONSENTS_FILE_PATH, "utf8"),
  );
  if (
    !Array.isArray(records) ||
    !records.every(
      (record): record is ConsentRecord =>
        typeof record === "object" &&
        record !== null &&
        typeof record.referenceId === "string" &&
        (typeof record.transactionId === "string" ||
          record.transactionId === null) &&
        typeof record.status === "string" &&
        CONSENT_STATUSES.has(record.status as ConsentStatus) &&
        typeof record.updatedAt === "string",
    )
  ) {
    throw new Error("The consent data file has an invalid format.");
  }

  return records;
}

function writeConsentStatus(
  referenceId: string,
  status: ConsentStatus,
  transactionId?: string,
): void {
  const normalizedReferenceId = referenceId.trim().toLowerCase();
  const records = readConsentRecords();
  const existingIndex = records.findIndex(
    (record) => record.referenceId.toLowerCase() === normalizedReferenceId,
  );
  const record: ConsentRecord = {
    referenceId: referenceId.trim(),
    transactionId:
      transactionId ??
      (existingIndex >= 0 ? records[existingIndex].transactionId : null),
    status,
    updatedAt: new Date().toISOString(),
  };

  if (existingIndex >= 0) {
    records[existingIndex] = record;
  } else {
    records.push(record);
  }

  writeJsonFileAtomic(CONSENTS_FILE_PATH, records);
}

export function saveConsentReference(
  referenceId: string,
  transactionId: string,
): void {
  writeConsentStatus(referenceId, "created", transactionId);
}

export function stopProcessing(
  referenceId: string,
  status: "withdrawn" | "expired",
): void {
  writeConsentStatus(referenceId, status);
}

export function resumeProcessing(
  referenceId: string,
  transactionId: string,
): void {
  writeConsentStatus(referenceId, "granted", transactionId);
}

export function isConsentProcessingAllowed(referenceId: string): boolean {
  const normalizedReferenceId = referenceId.trim().toLowerCase();
  const record = readConsentRecords().find(
    (consent) => consent.referenceId.toLowerCase() === normalizedReferenceId,
  );

  return record?.status !== "withdrawn" && record?.status !== "expired";
}

export function deleteConsentState(referenceId: string): boolean {
  const normalizedReferenceId = referenceId.trim().toLowerCase();
  const records = readConsentRecords();
  const remainingRecords = records.filter(
    (record) => record.referenceId.toLowerCase() !== normalizedReferenceId,
  );
  const deleted = remainingRecords.length !== records.length;

  if (deleted) {
    writeJsonFileAtomic(CONSENTS_FILE_PATH, remainingRecords);
  }

  return deleted;
}
