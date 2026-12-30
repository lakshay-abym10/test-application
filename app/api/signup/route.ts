import { NextResponse, type NextRequest } from "next/server";
import {
  AUTH_COOKIE_NAME,
  createSessionToken,
  createUserAccount,
  getAuthCookieOptions,
  getAuthSecret,
  type LeadUser,
} from "@/lib/auth";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const secret = getAuthSecret();
  if (!secret) {
    return NextResponse.json(
      { error: "Account creation is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid signup request." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!isRecord(payload)) {
    return NextResponse.json(
      { error: "Enter a valid email and password." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { email, password, confirmPassword } = payload;
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    typeof confirmPassword !== "string"
  ) {
    return NextResponse.json(
      { error: "Enter a valid email and password." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(normalizedEmail) || normalizedEmail.length > 254) {
    return NextResponse.json(
      { error: "Enter a valid email address." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: "Password must be between 8 and 128 characters." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (password !== confirmPassword) {
    return NextResponse.json(
      { error: "Passwords do not match." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  let user: LeadUser | null;
  try {
    user = createUserAccount(normalizedEmail, password);
  } catch (error) {
    console.error("Unable to create user account.", error);
    return NextResponse.json(
      { error: "Unable to create your account right now." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!user) {
    return NextResponse.json(
      { error: "An account with this email already exists. Please sign in." },
      { status: 409, headers: { "Cache-Control": "no-store" } },
    );
  }

  const response = NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(
    AUTH_COOKIE_NAME,
    createSessionToken(user.userId, secret),
    getAuthCookieOptions(),
  );

  return response;
}
