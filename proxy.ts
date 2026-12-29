import { NextResponse, type NextRequest } from "next/server";
import {
  AUTH_COOKIE_NAME,
  getAuthConfig,
  isValidSessionToken,
} from "@/lib/auth";

export function proxy(request: NextRequest) {
  const config = getAuthConfig();
  const session = request.cookies.get(AUTH_COOKIE_NAME)?.value;

  if (!config || !isValidSessionToken(session, config.secret)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/content/:path*"],
};
