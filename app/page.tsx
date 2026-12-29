"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

const steps = [
  {
    number: "01",
    title: "Get specific",
    description:
      "Define the people you help best. A focused audience makes every message more relevant.",
    icon: "◎",
  },
  {
    number: "02",
    title: "Give value first",
    description:
      "Share a useful guide, a sharp insight, or a simple tool worth exchanging an email for.",
    icon: "✳",
  },
  {
    number: "03",
    title: "Follow up like a human",
    description:
      "Reach out with context, keep it personal, and make the next step easy to understand.",
    icon: "↗",
  },
];

export default function Home() {
  const [submitted, setSubmitted] = useState<{
    name: string;
    username: string;
    email: string;
  } | null>(null);
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const transactionID =
      form.querySelector<HTMLInputElement>(
        'input[name="da-transaction-id"]',
      )?.value;

    if (!transactionID?.trim()) {
      setSubmitError(
        "The consent transaction ID is missing. Please try again after accepting the consent notice.",
      );
      return;
    }

    setSubmitError("");
    setSubmitting(true);
    const lead = {
      name: String(formData.get("name") ?? ""),
      username: String(formData.get("username") ?? ""),
      email: String(formData.get("email") ?? ""),
    };

    try {
      const response = await fetch("/api/lead-generation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...lead, transactionID }),
      });
      const result = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;

      if (!response.ok) {
        setSubmitError(result?.error ?? "Unable to submit the lead form.");
        return;
      }

      setSubmitted(lead);
    } catch {
      setSubmitError("Unable to reach the lead form service. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main>
      <header className="site-header">
        <a className="wordmark" href="#" aria-label="Good Leads home">
          <span className="wordmark-icon" aria-hidden="true">
            g
          </span>
          goodleads<span className="wordmark-period">.</span>
        </a>
        <nav className="navigation" aria-label="Main navigation">
          <a href="#playbook">The playbook</a>
          <Link href="/login">Member login</Link>
          <a className="nav-cta" href="#get-started">
            Get your lead plan <span aria-hidden="true">↗</span>
          </a>
        </nav>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="status-dot" />
            A little less guessing. A lot more growing.
          </div>
          <h1>
            Find your people.
            <br />
            <span>Grow your thing.</span>
          </h1>
          <p className="hero-description">
            Great leads don’t happen by accident. Learn a simple, human way to
            attract the right people and turn first hellos into lasting
            customers.
          </p>
          <a className="text-link" href="#playbook">
            Explore the 3-step playbook <span aria-hidden="true">↓</span>
          </a>

          <div className="hero-proof">
            <div className="avatar-stack" aria-hidden="true">
              <span className="avatar avatar-one">J</span>
              <span className="avatar avatar-two">M</span>
              <span className="avatar avatar-three">A</span>
              <span className="avatar avatar-four">+</span>
            </div>
            <p>
              Built for small teams
              <br />
              <strong>with big plans.</strong>
            </p>
          </div>
        </div>

        <div className="form-wrap" id="get-started">
          <div className="form-sparkle sparkle-one" aria-hidden="true">
            ✳
          </div>
          <div className="form-sparkle sparkle-two" aria-hidden="true">
            ✦
          </div>
          <div className="form-card">
            {submitted ? (
              <div className="success-state" role="status">
                <div className="success-icon" aria-hidden="true">
                  ✓
                </div>
                <p className="form-kicker">YOU’RE ON YOUR WAY</p>
                <h2>Nice to meet you, {submitted.name}.</h2>
                <p className="success-copy">
                  Your sample lead plan is ready to take shape. We’ve got{" "}
                  <strong>{submitted.username}</strong> and{" "}
                  <strong>{submitted.email}</strong> for this demo.
                </p>
                <button
                  className="reset-button"
                  onClick={() => setSubmitted(null)}
                  type="button"
                >
                  Try the form again <span aria-hidden="true">↗</span>
                </button>
              </div>
            ) : (
              <>
                <div className="card-topline">
                  <span className="form-kicker">YOUR NEXT CHAPTER STARTS HERE</span>
                  <span className="free-badge">FREE GUIDE</span>
                </div>
                <h2>Make your next lead a good one.</h2>
                <p className="form-description">
                  Get the practical, no-fluff guide to finding and winning
                  customers who fit.
                </p>
                <form className="lead-form" onSubmit={handleSubmit}>
                  <label htmlFor="name">Your name</label>
                  <input
                    autoComplete="name"
                    id="name"
                    name="name"
                    placeholder="e.g. Alex Morgan"
                    required
                  />

                  <label htmlFor="username">Username</label>
                  <input
                    autoComplete="username"
                    id="username"
                    name="username"
                    placeholder="e.g. @alexmorgan"
                    required
                  />

                  <label htmlFor="email">Email address</label>
                  <input
                    autoComplete="email"
                    id="email"
                    name="email"
                    placeholder="you@company.com"
                    required
                    type="email"
                  />

                  <label className="lead-consent">
                    <input
                      da-trigger="lead_generation"
                      name="processingConsent"
                      da-trigger-mode="silent"
                      required
                      type="checkbox"
                    />
                    <span>
                      I consent to my data being processed for this lead
                      generation request.{" "}
                      <a
                        className="consent-details"
                        da-trigger="lead_generation"
                        href="#"
                      >
                        View Details
                      </a>
                    </span>
                  </label>

                  {submitError && (
                    <p className="auth-message" role="alert">
                      {submitError}
                    </p>
                  )}

                  <button
                    className="submit-button"
                    disabled={submitting}
                    type="submit"
                  >
                    {submitting ? "Submitting..." : "Get the free guide"}{" "}
                    <span aria-hidden="true">↗</span>
                  </button>
                </form>
                <p className="privacy-note">
                  <span aria-hidden="true">◈</span> Demo only — the form
                  validates your submission but does not save your details.
                </p>
              </>
            )}
          </div>
          <div className="form-footnote">
            <span aria-hidden="true">✳</span> The good stuff, minus the
            guesswork.
          </div>
        </div>
      </section>

      <section className="playbook" id="playbook">
        <div className="section-heading">
          <div>
            <p className="section-kicker">THE GOOD LEADS PLAYBOOK</p>
            <h2>
              A better way to
              <br />
              <span>grow starts here.</span>
            </h2>
          </div>
          <p className="section-intro">
            Lead generation is simply helping the right people discover you,
            trust you, and take the next step. Start with these three.
          </p>
        </div>
        <div className="steps-grid">
          {steps.map((step) => (
            <article className="step-card" key={step.number}>
              <div className="step-topline">
                <span className="step-icon" aria-hidden="true">
                  {step.icon}
                </span>
                <span className="step-number">{step.number}</span>
              </div>
              <h3>{step.title}</h3>
              <p>{step.description}</p>
            </article>
          ))}
        </div>
        <div className="closing-banner">
          <div>
            <p className="section-kicker">READY WHEN YOU ARE</p>
            <h2>Your next great customer is out there.</h2>
          </div>
          <a href="#get-started">
            Let’s go find them <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>

      <footer className="site-footer">
        <a className="wordmark footer-wordmark" href="#">
          <span className="wordmark-icon" aria-hidden="true">
            g
          </span>
          goodleads<span className="wordmark-period">.</span>
        </a>
        <div
          id="privacy-center-root"
          data-token-url="/api/da-privacy-token"
        ></div>
        <p>Good relationships make great leads. © 2026 Goodleads</p>
        <a href="#get-started">Start growing <span aria-hidden="true">↑</span></a>
      </footer>
    </main>
  );
}
