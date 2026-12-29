"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);

    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.get("email"),
          password: formData.get("password"),
        }),
      });
      const result = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setError(result?.error ?? "Unable to sign in.");
        return;
      }

      router.push("/content");
    } catch {
      setError("Unable to reach the login service. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <label htmlFor="email">Email address</label>
      <input
        autoComplete="username"
        id="email"
        name="email"
        placeholder="you@company.com"
        required
        type="email"
      />

      <label htmlFor="password">Password</label>
      <input
        autoComplete="current-password"
        id="password"
        name="password"
        placeholder="Your password"
        required
        type="password"
      />

      {error && (
        <p aria-live="polite" className="auth-message" role="alert">
          {error}
        </p>
      )}

      <button className="submit-button" disabled={pending} type="submit">
        {pending ? "Signing in…" : "Sign in"} <span aria-hidden="true">↗</span>
      </button>
    </form>
  );
}
