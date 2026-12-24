"use client";

import { track } from "@repo/sdk";
import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";

export function SignupForm({ plan }: { plan: "free" | "plus" }) {
  const [submitted, setSubmitted] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitted) return;
    setSubmitted(true);
    void track("signup", { plan });
  }

  return (
    <div className="signup-card">
      {submitted ? (
        <div role="status" className="signup-success">
          <h2>Demo signup complete.</h2>
          <Link href="/">Back to Dayframe</Link>
        </div>
      ) : (
        <form onSubmit={submit}>
          <label htmlFor="workspace-name">Workspace name</label>
          <input
            id="workspace-name"
            placeholder="Studio North"
            required
            maxLength={80}
          />
          <button className="button" type="submit">
            Complete demo signup
          </button>
        </form>
      )}
    </div>
  );
}
