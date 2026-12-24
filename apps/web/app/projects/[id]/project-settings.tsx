"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { api, errorMessage, isUnauthorized } from "../../../lib/api";
import { useSessionExpired } from "../workspace-shell";
import { useWorkspaceData } from "../use-workspace-data";
import styles from "../workspace.module.css";
import { SdkSetup } from "./sdk-setup";

const dateFormat = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export function ProjectSettings({ projectId }: { projectId: string }) {
  const sessionExpired = useSessionExpired();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const [project, organizations] = await Promise.all([
        api.project(projectId, signal),
        api.organizations(signal),
      ]);
      return { project, organizations };
    },
    [projectId],
  );
  const { state, setState, reload } = useWorkspaceData(load);
  const [confirming, setConfirming] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [actionError, setActionError] = useState<string>();

  if (state.kind === "loading")
    return (
      <p className={styles.state} role="status">
        Loading project…
      </p>
    );
  if (state.kind === "error")
    return (
      <div className={styles.state}>
        <p className={styles.error} role="alert">
          {state.message}
        </p>
        <button type="button" className={styles.secondary} onClick={reload}>
          Try again
        </button>
        <Link className={styles.textLink} href="/projects">
          Back to projects
        </Link>
      </div>
    );

  const { project, organizations } = state.data;
  const organization = organizations.find(
    (item) => item.id === project.organizationId,
  );
  const canRotate = organization?.role === "OWNER";

  async function copyKey() {
    setActionError(undefined);
    try {
      await navigator.clipboard.writeText(project.publicKey);
      setNotice("Key copied.");
    } catch {
      setNotice(undefined);
      setActionError(
        "Unable to copy the key. Select and copy the displayed value.",
      );
    }
  }

  async function rotateKey() {
    if (rotating || !canRotate) return;
    setRotating(true);
    setActionError(undefined);
    setNotice(undefined);

    try {
      const updatedProject = await api.rotateKey(project.id);
      setState({
        kind: "ready",
        data: { project: updatedProject, organizations },
      });
      setNotice("A new public key has been generated.");
      setConfirming(false);
    } catch (failure) {
      if (isUnauthorized(failure)) sessionExpired();
      else {
        setActionError(errorMessage(failure));
        reload();
      }
      setConfirming(false);
    } finally {
      setRotating(false);
    }
  }

  return (
    <>
      <Link href="/projects" className={styles.backLink}>
        ← Back to projects
      </Link>
      <div className={styles.pageHeading}>
        <h1>{project.name}</h1>
        <p>Project settings</p>
      </div>

      <div className={styles.settingsGrid}>
        <section className={styles.card}>
          <div className={styles.cardHeading}>
            <h2>Project details</h2>
          </div>
          <dl className={styles.details}>
            <div>
              <dt>Organization</dt>
              <dd>{organization?.name ?? "Organization"}</dd>
            </div>
            <div>
              <dt>Your role</dt>
              <dd>{organization?.role ?? "Member"}</dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd>{dateFormat.format(new Date(project.createdAt))}</dd>
            </div>
            <div>
              <dt>Last updated</dt>
              <dd>{dateFormat.format(new Date(project.updatedAt))}</dd>
            </div>
            <div>
              <dt>Project ID</dt>
              <dd className={styles.mono}>{project.id}</dd>
            </div>
          </dl>
        </section>

        <section className={styles.card}>
          <div className={styles.cardHeading}>
            <h2>Public ingestion key</h2>
          </div>
          <div className={styles.keyPanel}>
            <p>
              Use this key to identify the project when sending analytics
              events.
            </p>
            <div className={styles.keyRow}>
              <code className={styles.key} data-testid="public-key">
                {project.publicKey}
              </code>
              <button
                type="button"
                className={styles.secondary}
                onClick={copyKey}
                disabled={rotating}
              >
                Copy key
              </button>
            </div>
            {notice && (
              <p className={styles.success} role="status">
                {notice}
              </p>
            )}
            {actionError && (
              <p className={styles.error} role="alert">
                {actionError}
              </p>
            )}

            {canRotate ? (
              confirming ? (
                <div className={styles.confirmation}>
                  <p>
                    Replace this key? The previous key will no longer identify
                    this project.
                  </p>
                  <div className={styles.buttonRow}>
                    <button
                      type="button"
                      className={styles.danger}
                      onClick={rotateKey}
                      disabled={rotating}
                    >
                      {rotating ? "Replacing…" : "Confirm rotation"}
                    </button>
                    <button
                      type="button"
                      className={styles.secondary}
                      onClick={() => setConfirming(false)}
                      disabled={rotating}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className={styles.secondary}
                  onClick={() => {
                    setNotice(undefined);
                    setActionError(undefined);
                    setConfirming(true);
                  }}
                >
                  Rotate public key
                </button>
              )
            ) : (
              <p className={styles.hint}>
                Only organization owners can rotate the key.
              </p>
            )}
          </div>
        </section>
        <SdkSetup key={project.publicKey} publicKey={project.publicKey} />
      </div>
    </>
  );
}
