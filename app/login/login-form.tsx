"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "@/app/actions";

const initialState: LoginState = { error: null };

export function LoginForm() {
  const [state, formAction, pending] = useActionState(
    loginAction,
    initialState,
  );

  return (
    <form action={formAction} className="auth-form">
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

      {state.error && (
        <p aria-live="polite" className="auth-message" role="alert">
          {state.error}
        </p>
      )}

      <button className="submit-button" disabled={pending} type="submit">
        {pending ? "Signing in…" : "Sign in"} <span aria-hidden="true">↗</span>
      </button>
    </form>
  );
}
