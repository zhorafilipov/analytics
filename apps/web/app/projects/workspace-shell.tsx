"use client";

import type { AuthUser } from "@repo/shared";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { ReactNode } from "react";
import { api, errorMessage, isUnauthorized } from "../../lib/api";
import styles from "./workspace.module.css";

const SessionExpiredContext = createContext<(() => void) | null>(null);

export function useSessionExpired() {
  const endSession = useContext(SessionExpiredContext);
  if (!endSession) throw new Error("Workspace session context is missing");
  return endSession;
}

type SessionState =
  | { kind: "loading" | "redirecting" }
  | { kind: "ready"; user: AuthUser }
  | { kind: "error"; message: string };

export function WorkspaceShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [session, setSession] = useState<SessionState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutError, setLogoutError] = useState<string>();

  const endSession = useCallback(() => {
    setSession({ kind: "redirecting" });
    router.replace("/login");
  }, [router]);

  const retry = useCallback(() => {
    setSession({ kind: "loading" });
    setAttempt((value) => value + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    api
      .me(controller.signal)
      .then((user) => {
        if (!controller.signal.aborted) setSession({ kind: "ready", user });
      })
      .catch((failure) => {
        if (controller.signal.aborted) return;
        if (isUnauthorized(failure)) endSession();
        else setSession({ kind: "error", message: errorMessage(failure) });
      });
    return () => controller.abort();
  }, [attempt, endSession]);

  useEffect(() => {
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) retry();
    }
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, [retry]);

  async function logout() {
    if (signingOut) return;
    setSigningOut(true);
    setLogoutError(undefined);
    try {
      await api.logout();
      endSession();
    } catch (failure) {
      setLogoutError(errorMessage(failure));
      setSigningOut(false);
    }
  }

  return (
    <div className={styles.workspace}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link className={styles.brand} href="/projects">
            SaaS Analytics
          </Link>
          <nav className={styles.navigation} aria-label="Workspace navigation">
            <Link className={styles.activeLink} href="/projects">
              Projects
            </Link>
            <Link href="/">System status</Link>
          </nav>
          {session.kind === "ready" && (
            <div className={styles.account}>
              <span className={styles.email} title={session.user.email}>
                {session.user.email}
              </span>
              <button
                type="button"
                className={styles.secondary}
                onClick={logout}
                disabled={signingOut}
              >
                {signingOut ? "Signing out…" : "Sign out"}
              </button>
            </div>
          )}
        </div>
      </header>

      <main className={styles.main}>
        {logoutError && (
          <p className={styles.error} role="alert">
            {logoutError}
          </p>
        )}
        {session.kind === "loading" && (
          <p className={styles.state} role="status">
            Checking your session…
          </p>
        )}
        {session.kind === "redirecting" && (
          <p className={styles.state} role="status">
            Redirecting to sign in…
          </p>
        )}
        {session.kind === "error" && (
          <div className={styles.state}>
            <p className={styles.error} role="alert">
              {session.message}
            </p>
            <button type="button" className={styles.secondary} onClick={retry}>
              Try again
            </button>
            <Link className={styles.textLink} href="/login">
              Sign in
            </Link>
          </div>
        )}
        {session.kind === "ready" && (
          <SessionExpiredContext.Provider value={endSession}>
            {children}
          </SessionExpiredContext.Provider>
        )}
      </main>
    </div>
  );
}
