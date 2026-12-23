"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import styles from "./page.module.css";

export function RefreshButton() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <button
      type="button"
      className={styles.refresh}
      disabled={isPending}
      onClick={() => startTransition(() => router.refresh())}
    >
      {isPending ? "Checking…" : "Check again"}
    </button>
  );
}
