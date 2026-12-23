"use client";

import { useEffect, useState } from "react";
import { errorMessage, isUnauthorized } from "../../lib/api";
import { useSessionExpired } from "./workspace-shell";

type DataState<T> =
  | { kind: "loading" }
  | { kind: "ready"; data: T }
  | { kind: "error"; message: string };

export function useWorkspaceData<T>(load: (signal: AbortSignal) => Promise<T>) {
  const sessionExpired = useSessionExpired();
  const [state, setState] = useState<DataState<T>>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ kind: "ready", data });
      })
      .catch((failure) => {
        if (controller.signal.aborted) return;
        if (isUnauthorized(failure)) sessionExpired();
        else setState({ kind: "error", message: errorMessage(failure) });
      });
    return () => controller.abort();
  }, [load, attempt, sessionExpired]);

  function reload() {
    setState({ kind: "loading" });
    setAttempt((value) => value + 1);
  }

  return { state, setState, reload };
}
