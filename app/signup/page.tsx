import Link from "next/link";
import { SignupForm } from "./signup-form";

export default function SignupPage() {
  return (
    <main className="auth-shell">
      <section aria-labelledby="signup-title" className="auth-card">
        <p className="section-kicker">A GOOD PLACE TO START</p>
        <h1 id="signup-title">Create your account.</h1>
        <p className="auth-description">
          Sign up to read your practical guide to finding and growing great
          leads.
        </p>
        <SignupForm />
        <Link className="auth-back-link" href="/login">
          Already have an account? Sign in
        </Link>
      </section>
    </main>
  );
}
