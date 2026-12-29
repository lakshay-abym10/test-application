import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { logoutAction } from "@/app/actions";
import {
  AUTH_COOKIE_NAME,
  findUserById,
  getUserIdFromSessionToken,
} from "@/lib/auth";

export default function ContentPage() {
  return (
    <Suspense
      fallback={
        <main className="auth-shell">
          <p role="status">Loading your guide…</p>
        </main>
      }
    >
      <ProtectedContent />
    </Suspense>
  );
}

async function ProtectedContent() {
  const cookieStore = await cookies();
  const userId = getUserIdFromSessionToken(
    cookieStore.get(AUTH_COOKIE_NAME)?.value,
  );
  if (!userId || !findUserById(userId)) {
    redirect("/login");
  }

  return (
    <div
          id="privacy-center-root"
          data-token-url="/api/da-privacy-token"
        ></div>
  );
}
