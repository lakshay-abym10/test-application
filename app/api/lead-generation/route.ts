import { NextResponse } from "next/server";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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


  return NextResponse.json(
    { success: true },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
