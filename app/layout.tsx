import type { Metadata } from "next";
import { Suspense } from "react";
import { Navbar } from "./components/navbar";
import "./globals.css";

export const metadata: Metadata = {
  title: "Goodleads — Find your people. Grow your thing.",
  description:
    "A practical, human guide to finding the right leads and growing your business.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <head>
        <script
          src="https://cdn.digitalanumati.com/uat/v1/anumati-dpdp-consent-v1.js"
          data-site-key="APP_lead-gen_1798461566721"
          application-id="058404e3-63d8-435e-b220-bdd6a08b0b14"
        ></script>
      </head>
      <body>
        <Suspense fallback={<header className="site-header" aria-hidden="true" />}>
          <Navbar />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
