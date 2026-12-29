import Link from "next/link";
import { cookies } from "next/headers";
import { logoutAction } from "@/app/actions";
import {
  AUTH_COOKIE_NAME,
  findUserById,
  getUserIdFromSessionToken,
} from "@/lib/auth";

export async function Navbar() {
  const cookieStore = await cookies();
  const userId = getUserIdFromSessionToken(
    cookieStore.get(AUTH_COOKIE_NAME)?.value,
  );
  const isLoggedIn = Boolean(userId && findUserById(userId));

  return (
    <header className="site-header">
      <Link className="wordmark" href="/" aria-label="Good Leads home">
        <span className="wordmark-icon" aria-hidden="true">
          g
        </span>
        goodleads<span className="wordmark-period">.</span>
      </Link>
      <nav className="navigation" aria-label="Main navigation">
        <Link href="/#playbook">The playbook</Link>
        {isLoggedIn ? (
          <>
            <Link href="/content">Content</Link>
            <Link href="/dpr-request">Privacy Center</Link>
            <form action={logoutAction}>
              <button className="logout-button" type="submit">
                Sign out
              </button>
            </form>
          </>
        ) : (
          <Link href="/login">Member login</Link>
        )}
        <Link className="nav-cta" href="/#get-started">
          Get your lead plan <span aria-hidden="true">↗</span>
        </Link>
      </nav>
    </header>
  );
}
