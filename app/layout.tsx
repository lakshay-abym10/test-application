import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Goodleads — Find your people. Grow your thing.",
  description:
    "A practical, human guide to finding the right leads and growing your business.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
