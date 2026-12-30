import {
  getInMemoryStore,
  MAX_MEMORY_RECORDS,
  type ConsentRecord,
  type ConsentStatus,
} from "@/lib/memory-store";

export type { ConsentStatus } from "@/lib/memory-store";

function writeConsentStatus(
  referenceId: string,
  status: ConsentStatus,
  transactionId?: string,
): void {
  const normalizedReferenceId = referenceId.trim().toLowerCase();
  const records = getInMemoryStore().consents;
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
    if (records.length >= MAX_MEMORY_RECORDS) {
      records.shift();
    }
    records.push(record);
  }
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
  const record = getInMemoryStore().consents.find(
    (consent) => consent.referenceId.toLowerCase() === normalizedReferenceId,
  );

  return record?.status !== "withdrawn" && record?.status !== "expired";
}

export function deleteConsentState(referenceId: string): boolean {
  const normalizedReferenceId = referenceId.trim().toLowerCase();
  const records = getInMemoryStore().consents;
  const existingIndex = records.findIndex(
    (record) => record.referenceId.toLowerCase() === normalizedReferenceId,
  );
  if (existingIndex < 0) {
    return false;
  }

  records.splice(existingIndex, 1);
  return true;
}
