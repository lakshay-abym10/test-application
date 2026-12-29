import { NextResponse, type NextRequest } from "next/server";
import {
  AUTH_COOKIE_NAME,
  findUserById,
  getUserIdFromSessionToken,
} from "@/lib/auth";

export function proxy(request: NextRequest) {
  const session = request.cookies.get(AUTH_COOKIE_NAME)?.value;
  const userId = getUserIdFromSessionToken(session);

  if (!userId || !findUserById(userId)) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/content/:path*"],
};
