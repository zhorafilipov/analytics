"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { api, errorMessage } from "../../lib/api";
import styles from "./auth-form.module.css";

export function AuthForm({
  mode,
  registered = false,
}: {
  mode: "login" | "register";
  registered?: boolean;
}) {
  const router = useRouter();
  const isRegister = mode === "register";
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;

    const form = new FormData(event.currentTarget);
    const credentials = {
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    };
    setPending(true);
    setError(undefined);

    try {
      if (isRegister) {
        await api.register(credentials);
        try {
          await api.login(credentials);
        } catch {
          router.replace("/login?registered=1");
          return;
        }
      } else {
        await api.login(credentials);
      }
      router.replace("/projects");
    } catch (failure) {
      setError(errorMessage(failure));
      setPending(false);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>
          SaaS Analytics
        </Link>
        <Link href="/">System status</Link>
      </header>

      <section className={styles.card}>
        <h1>{isRegister ? "Create your account" : "Sign in"}</h1>
        <p className={styles.intro}>
          {isRegister
            ? "Set up a personal workspace for your website projects."
            : "Access your analytics workspace and projects."}
        </p>

        {registered && (
          <p className={styles.notice} role="status">
            Your account is ready. Sign in to continue.
          </p>
        )}
        {error && (
          <p className={styles.error} role="alert">
            {error}
          </p>
        )}

        <form className={styles.form} onSubmit={submit}>
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="username"
            maxLength={254}
            placeholder="you@example.com"
            required
            disabled={pending}
          />
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete={isRegister ? "new-password" : "current-password"}
            minLength={isRegister ? 15 : 1}
            maxLength={128}
            required
            disabled={pending}
            aria-describedby={isRegister ? "password-hint" : undefined}
          />
          {isRegister && (
            <p className={styles.hint} id="password-hint">
              Use at least 15 characters.
            </p>
          )}
          <button className={styles.primary} type="submit" disabled={pending}>
            {pending
              ? isRegister
                ? "Creating account…"
                : "Signing in…"
              : isRegister
                ? "Create account"
                : "Sign in"}
          </button>
        </form>

        <p className={styles.switchMode}>
          {isRegister ? "Already have an account?" : "New to SaaS Analytics?"}{" "}
          <Link href={isRegister ? "/login" : "/register"}>
            {isRegister ? "Sign in" : "Create an account"}
          </Link>
        </p>
      </section>
    </main>
  );
}
