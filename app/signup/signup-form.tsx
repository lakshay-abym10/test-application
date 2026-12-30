"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function SignupForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setPending(true);

    const formData = new FormData(event.currentTarget);
    try {
      const response = await fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: formData.get("email"),
          password: formData.get("password"),
          confirmPassword: formData.get("confirmPassword"),
        }),
      });
      const result = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setError(result?.error ?? "Unable to create your account.");
        return;
      }

      router.push("/content");
    } catch {
      setError("Unable to reach the signup service. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <label htmlFor="signup-email">Email address</label>
      <input
        autoComplete="email"
        id="signup-email"
        maxLength={254}
        name="email"
        placeholder="you@company.com"
        required
        type="email"
      />

      <label htmlFor="signup-password">Password</label>
      <input
        autoComplete="new-password"
        id="signup-password"
        maxLength={128}
        minLength={8}
        name="password"
        placeholder="At least 8 characters"
        required
        type="password"
      />

      <label htmlFor="confirm-password">Confirm password</label>
      <input
        autoComplete="new-password"
        id="confirm-password"
        maxLength={128}
        minLength={8}
        name="confirmPassword"
        placeholder="Enter your password again"
        required
        type="password"
      />

      {error && (
        <p aria-live="polite" className="auth-message" role="alert">
          {error}
        </p>
      )}

      <button className="submit-button" disabled={pending} type="submit">
        {pending ? "Creating account…" : "Create account"}{" "}
        <span aria-hidden="true">↗</span>
      </button>
    </form>
  );
}
