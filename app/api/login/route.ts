import { NextResponse, type NextRequest } from "next/server";
import {
  AUTH_COOKIE_NAME,
  createSessionToken,
  getAuthSecret,
  getUsers,
  SESSION_MAX_AGE_SECONDS,
  verifyCredentials,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json(
      { error: "Invalid request origin." },
      { status: 403, headers: { "Cache-Control": "no-store" } },
    );
  }

  const secret = getAuthSecret();
  const users = getUsers();
  if (!secret || users.length === 0) {
    return NextResponse.json(
      { error: "Login is not configured." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }

  let credentials: unknown;
  try {
    credentials = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid login request." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (
    typeof credentials !== "object" ||
    credentials === null ||
    Array.isArray(credentials)
  ) {
    return NextResponse.json(
      { error: "Enter your email and password." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { email, password } = credentials as Record<string, unknown>;
  if (typeof email !== "string" || typeof password !== "string") {
    return NextResponse.json(
      { error: "Enter your email and password." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const user = verifyCredentials(email, password, users);
  if (!user) {
    return NextResponse.json(
      { error: "The email or password is incorrect." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  const response = NextResponse.json(
    { success: true },
    { headers: { "Cache-Control": "no-store" } },
  );
  response.cookies.set(
    AUTH_COOKIE_NAME,
    createSessionToken(user.userId, secret),
    {
      httpOnly: true,
      maxAge: SESSION_MAX_AGE_SECONDS,
      path: "/",
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    },
  );

  return response;
}
