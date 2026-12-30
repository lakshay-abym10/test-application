This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Login-protected lead generation guide

The lead generation guide is available at `/content`. The runtime starts with user records from `data/users.json`. The first entry is the demo account:

```text
Email: demo@example.com
Password: demo123
```

Each user object contains `userId`, `email`, `password`, and `referenceId`; `password` and `referenceId` may be `null`. Runtime user and consent records are held in in-memory arrays capped at 20 entries each. New users evict the oldest non-seed user at capacity; the first user loaded from `users.json` is protected. New consent records evict the oldest consent at capacity. Development uses local demo signing keys automatically. Copy `.env.example` to `.env.local` and set `DA_API_BASE_URL` and the server-only `SERVER_API_KEY` to submit a lead; never expose the API key in client code.

Users can create an account at `/signup`; new passwords are stored as scrypt hashes and new accounts start with `referenceId: null`. An existing lead record with the same email and a null password can be claimed during signup. The `/api/login` and `/api/signup` endpoints use the in-memory user array and set a signed, HTTP-only `lead_gen_auth` cookie. `proxy.ts` and the content page require a valid user in that array before serving `/content`. The privacy-token API uses the cookie's user ID to find that user's `referenceId`.

The public lead form submits `name`, `username`, `email`, and `transactionID` to `/api/lead-generation`. The endpoint verifies the transaction with Digital Anumati at `DA_API_BASE_URL` plus `/api/v1/server/transaction/verify`, using the server-only `SERVER_API_KEY`. It sends the transaction ID, email reference, `referenceIdFlag: "email"`, and reference info. After a successful verification, it creates or updates the matching user in `data/users.json`, using the verification email as `referenceId`; new users have `password: null` and cannot log in until password setup is added. For a signed-in user, the email is taken from that user's JSON entry.

The JSON files are seed data only; runtime changes are not written back. In-memory state resets when the process restarts and is not shared across Vercel function instances, so this setup is for local/demo use and does not provide reliable Vercel persistence. Use a database for production. The user seed file contains demo credentials and must not be exposed publicly.

`POST /api/webhook` handles Digital Anumati events. It stores consent state in the in-memory consent array, blocks privacy-token issuance for withdrawn or expired consent, and removes matching user and consent records for `data.deleted`. Required postbacks are sent to `/api/v1/server/consent/action` with `SERVER_API_KEY`; email actions are logged because no email provider is configured. For safety, production requires `DA_WEBHOOK_SECRET` in the `x-da-webhook-secret` header; local development may omit it. The route acknowledges valid events before processing with Next.js `after()`, which is best-effort and does not retry failed work. Use a durable queue if event processing or postbacks must be guaranteed.

These credentials and development signing keys are for local demos only. Before deployment, replace the demo users and set unique `AUTH_SECRET` and `SIGNING_KEY` values in the production environment. Use HTTPS in production; the cookie is marked secure automatically.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
