import { getApiStatus } from "./health";
import Link from "next/link";
import type { Metadata } from "next";
import { RefreshButton } from "./refresh-button";
import styles from "./page.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "System status" };

const statusDetails = {
  healthy: {
    title: "All systems operational",
    description: "The API is responding and PostgreSQL is reachable.",
    api: "Operational",
    database: "Connected",
  },
  degraded: {
    title: "Database unavailable",
    description: "The API is running, but it cannot connect to PostgreSQL.",
    api: "Responding",
    database: "Unavailable",
  },
  unavailable: {
    title: "API status unavailable",
    description: "The health endpoint did not return a valid response.",
    api: "Unavailable",
    database: "Unknown",
  },
};

export default async function Home() {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3002";
  const status = await getApiStatus(apiUrl);
  const details = statusDetails[status];

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={styles.brand}>SaaS Analytics</p>
        <nav className={styles.navigation} aria-label="Main navigation">
          <Link href="/projects">Projects</Link>
          <Link href="/login">Sign in</Link>
          <a href={new URL("/docs", apiUrl).href}>API documentation ↗</a>
        </nav>
      </header>

      <section className={styles.content}>
        <h1>System status</h1>
        <article
          className={styles.card}
          data-status={status}
          aria-live="polite"
        >
          <div className={styles.summary}>
            <span className={styles.indicator} aria-hidden="true" />
            <div>
              <h2>{details.title}</h2>
              <p>{details.description}</p>
            </div>
          </div>
          <dl className={styles.services}>
            <div>
              <dt>Analytics API</dt>
              <dd>{details.api}</dd>
            </div>
            <div>
              <dt>PostgreSQL</dt>
              <dd>{details.database}</dd>
            </div>
          </dl>
          <div className={styles.footer}>
            <a
              className={styles.endpoint}
              href={new URL("/health", apiUrl).href}
            >
              GET /health ↗
            </a>
            <RefreshButton />
          </div>
        </article>
      </section>
    </main>
  );
}
