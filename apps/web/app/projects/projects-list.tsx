"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { FormEvent } from "react";
import { api, errorMessage, isUnauthorized } from "../../lib/api";
import { useSessionExpired } from "./workspace-shell";
import { useWorkspaceData } from "./use-workspace-data";
import styles from "./workspace.module.css";

async function loadProjects(signal: AbortSignal) {
  const [organizations, projects] = await Promise.all([
    api.organizations(signal),
    api.projects(signal),
  ]);
  return { organizations, projects };
}

export function ProjectsList() {
  const router = useRouter();
  const sessionExpired = useSessionExpired();
  const { state, reload } = useWorkspaceData(loadProjects);
  const [organizationId, setOrganizationId] = useState("");
  const [creating, setCreating] = useState(false);
  const [formError, setFormError] = useState<string>();

  if (state.kind === "loading")
    return (
      <p className={styles.state} role="status">
        Loading projects…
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
      </div>
    );

  const { organizations, projects } = state.data;
  const ownerOrganizations = organizations.filter(
    (organization) => organization.role === "OWNER",
  );
  const selectedOrganization =
    ownerOrganizations.find(
      (organization) => organization.id === organizationId,
    ) ?? ownerOrganizations[0];

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating || !selectedOrganization) return;

    const form = new FormData(event.currentTarget);
    setCreating(true);
    setFormError(undefined);

    try {
      const project = await api.createProject({
        organizationId: selectedOrganization.id,
        name: String(form.get("name") ?? "").trim(),
      });
      router.push(`/projects/${encodeURIComponent(project.id)}`);
    } catch (failure) {
      if (isUnauthorized(failure)) sessionExpired();
      else setFormError(errorMessage(failure));
      setCreating(false);
    }
  }

  return (
    <>
      <div className={styles.pageHeading}>
        <h1>Projects</h1>
        <p>Manage your websites and their analytics ingestion keys.</p>
      </div>

      <div className={styles.projectGrid}>
        <section className={styles.card} aria-label="Project list">
          <div className={styles.cardHeading}>
            <h2>Your projects</h2>
            <span className={styles.count}>{projects.length}</span>
          </div>
          {projects.length === 0 ? (
            <div className={styles.empty}>
              <h3>No projects yet</h3>
              <p>Create a project to get an ingestion key for your website.</p>
            </div>
          ) : (
            <ul className={styles.projectList}>
              {projects.map((project) => (
                <li key={project.id}>
                  <Link
                    className={styles.projectLink}
                    href={`/projects/${encodeURIComponent(project.id)}`}
                  >
                    <div className={styles.projectName}>
                      <strong>{project.name}</strong>
                      <span>
                        {organizations.find(
                          (organization) =>
                            organization.id === project.organizationId,
                        )?.name ?? "Organization"}
                      </span>
                    </div>
                    <span className={styles.openProject}>
                      Settings <span aria-hidden="true">↗</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={styles.card}>
          <div className={styles.cardHeading}>
            <h2>New project</h2>
          </div>
          {selectedOrganization ? (
            <form className={styles.form} onSubmit={createProject}>
              {formError && (
                <p className={styles.error} role="alert">
                  {formError}
                </p>
              )}
              <label htmlFor="project-name">Project name</label>
              <input
                id="project-name"
                name="name"
                placeholder="My website"
                minLength={1}
                maxLength={120}
                required
                disabled={creating}
              />
              <label htmlFor="organization">Organization</label>
              <select
                id="organization"
                name="organizationId"
                value={selectedOrganization.id}
                onChange={(event) => setOrganizationId(event.target.value)}
                disabled={creating}
              >
                {ownerOrganizations.map((organization) => (
                  <option key={organization.id} value={organization.id}>
                    {organization.name}
                  </option>
                ))}
              </select>
              <button
                className={styles.primary}
                type="submit"
                disabled={creating}
              >
                {creating ? "Creating…" : "Create project"}
              </button>
            </form>
          ) : (
            <div className={styles.empty}>
              <p>
                You need an owner membership in an organization to create
                projects.
              </p>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
