import { Suspense } from "react";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { logoutAction } from "@/app/actions";
import {
  AUTH_COOKIE_NAME,
  getAuthConfig,
  isValidSessionToken,
} from "@/lib/auth";

const principles = [
  {
    number: "01",
    title: "Start with a clear audience",
    text: "Describe the people who get the most value from what you offer: their goals, challenges, and the moment they start looking for help. A specific audience makes it easier to choose useful topics and reach the right places.",
  },
  {
    number: "02",
    title: "Offer something genuinely useful",
    text: "Create a focused resource that helps your audience solve one real problem, such as a checklist, short guide, or practical workshop. Explain exactly what they will get, and ask only for the information you need to deliver it.",
  },
  {
    number: "03",
    title: "Make the next step easy",
    text: "Use a clear call to action and a short, welcoming follow-up. Share the promised resource, offer a relevant next step, and make it simple for someone to ask a question or opt out.",
  },
  {
    number: "04",
    title: "Learn from the whole journey",
    text: "Track which channels bring in the right-fit conversations, not just the most form fills. Review the path from first visit to meaningful discussion, then refine the message and experience based on what people actually find helpful.",
  },
];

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
  const config = getAuthConfig();
  const cookieStore = await cookies();
  if (
    !config ||
    !isValidSessionToken(
      cookieStore.get(AUTH_COOKIE_NAME)?.value,
      config.secret,
    )
  ) {
    redirect("/login");
  }

  return (
    <main className="content-page">
      <header className="site-header">
        <Link className="wordmark" href="/" aria-label="Good Leads home">
          <span aria-hidden="true" className="wordmark-icon">
            g
          </span>
          goodleads<span className="wordmark-period">.</span>
        </Link>
        <form action={logoutAction}>
          <button className="logout-button" type="submit">
            Sign out
          </button>
        </form>
      </header>

      <article className="guide">
        <div className="guide-label">
          <span aria-hidden="true" className="status-dot" />
          YOUR GENERATED LEAD-GENERATION GUIDE
        </div>
        <h1>
          Good leads start
          <br />
          <span>with good connections.</span>
        </h1>
        <p className="guide-intro">
          Lead generation is the thoughtful process of helping people who may
          benefit from your product or service discover you, understand your
          value, and choose whether to take a next step. The best approach
          earns attention with relevance and builds trust over time.
        </p>

        <div className="guide-callout">
          <p className="section-kicker">THE HUMAN APPROACH</p>
          <p>
            Aim for a useful conversation, not a bigger list. When your message
            meets a real need and the follow-up respects someone’s time, a new
            contact can grow into a lasting customer relationship.
          </p>
        </div>

        <div className="guide-steps">
          {principles.map((principle) => (
            <section className="guide-step" key={principle.number}>
              <span className="step-number">{principle.number}</span>
              <div>
                <h2>{principle.title}</h2>
                <p>{principle.text}</p>
              </div>
            </section>
          ))}
        </div>

        <footer className="guide-footer">
          <p>Make it useful. Keep it personal. Improve as you learn.</p>
          <Link href="/">
            Explore the Goodleads playbook <span aria-hidden="true">↗</span>
          </Link>
        </footer>
      </article>
    </main>
  );
}
