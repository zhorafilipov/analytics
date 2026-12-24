import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { PageAnalytics, PricingLink } from "./analytics";
import "./styles.css";

export const metadata: Metadata = {
  title: { default: "Dayframe", template: "%s · Dayframe" },
  description: "A demo workspace for planning your day.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PageAnalytics />
        <header className="site-header shell">
          <Link className="brand" href="/" aria-label="Dayframe home">
            <span className="brand-mark" aria-hidden="true" />
            Dayframe
          </Link>
          <nav aria-label="Main navigation">
            <PricingLink placement="navigation">Pricing</PricingLink>
            <Link className="button button-small" href="/signup">
              Sign up
            </Link>
          </nav>
        </header>
        <main className="shell">{children}</main>
      </body>
    </html>
  );
}
