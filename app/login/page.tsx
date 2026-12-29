import Link from "next/link";
import { LoginForm } from "./login-form";

export default function LoginPage() {
  return (
    <main className="auth-shell">
      <section aria-labelledby="login-title" className="auth-card">
        <p className="section-kicker">A GOOD PLACE TO START</p>
        <h1 id="login-title">Welcome back.</h1>
        <p className="auth-description">
          Sign in to read your practical guide to finding and growing great
          leads.
        </p>
        <LoginForm />
        <Link className="auth-back-link" href="/">
          ← Back to Goodleads
        </Link>
      </section>
    </main>
  );
}
