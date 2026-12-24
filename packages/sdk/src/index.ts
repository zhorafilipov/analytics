import type { EventInput, EventReceipt } from "@repo/shared";
import { getProjectState, randomId } from "./project-state.js";
import type { ProjectState } from "./project-state.js";

export interface SdkOptions {
  apiUrl: string;
  projectKey: string;
  /** Set to false on the first initialization to send the initial page manually. */
  trackInitialPage?: boolean;
}

export type EventProperties = NonNullable<EventInput["properties"]>;

interface SdkState {
  endpoint: string;
  projectKey: string;
  project: ProjectState;
}

let state: SdkState | undefined;
const initializedProjects = new WeakSet<ProjectState>();

/** Configure the SDK and send the initial page view once per project and document. */
export function init(options: SdkOptions): boolean {
  try {
    const url = new URL(options.apiUrl);
    if (
      typeof window === "undefined" ||
      !["http:", "https:"].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      typeof options.projectKey !== "string" ||
      options.projectKey.length !== 46 ||
      !/^pk_[A-Za-z0-9_-]{43}$/u.test(options.projectKey)
    ) {
      state = undefined;
      return false;
    }
    url.pathname = `${url.pathname.replace(/\/+$/, "")}/events`;
    const endpoint = url.href;
    const project = getProjectState(endpoint, options.projectKey);
    state = { endpoint, projectKey: options.projectKey, project };
    if (!initializedProjects.has(project)) {
      initializedProjects.add(project);
      if (options.trackInitialPage !== false) void page();
    }
    return true;
  } catch {
    state = undefined;
    return false;
  }
}

/** Change the current project's collection preference. */
export function setTrackingEnabled(enabled: boolean): void {
  if (typeof window !== "undefined") state?.project.setTrackingEnabled(enabled);
}

/** Clear the current project's visitor and session identifiers. */
export function resetIdentifiers(): void {
  if (typeof window !== "undefined") state?.project.resetIdentifiers();
}

async function sendEvent(
  name: string,
  properties?: EventProperties,
  route?: string,
): Promise<boolean> {
  if (!state || typeof window === "undefined") return false;
  const { endpoint, projectKey, project } = state;
  try {
    if (!project.isTrackingEnabled()) return false;
    const [path] = (route ?? window.location.pathname).split(/[?#]/u, 1);
    if (
      !path?.startsWith("/") ||
      (route !== undefined && (path.startsWith("//") || path.includes("\\")))
    ) {
      return false;
    }
    const now = Date.now();
    const { visitorId, sessionId } = project.recordActivity(now);
    const event: EventInput = {
      eventId: randomId(),
      name,
      visitorId,
      sessionId,
      path,
      occurredAt: new Date(now).toISOString(),
      ...(properties === undefined ? {} : { properties }),
    };
    const response = await window.fetch(endpoint, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      headers: {
        "Content-Type": "application/json",
        "X-Project-Key": projectKey,
      },
      body: JSON.stringify(event),
    });
    if (response.status !== 201 && response.status !== 200) return false;
    const receipt = (await response.json()) as Partial<EventReceipt> | null;
    return (
      receipt?.eventId === event.eventId &&
      receipt.status === (response.status === 201 ? "stored" : "duplicate")
    );
  } catch {
    return false;
  }
}

/** Send an event for the current browser path. */
export function track(
  name: string,
  properties?: EventProperties,
): Promise<boolean> {
  return sendEvent(name, properties);
}

/** Send a page_view for the current browser path or an explicit SPA route. */
export function page(properties?: EventProperties): Promise<boolean>;
export function page(
  path: string,
  properties?: EventProperties,
): Promise<boolean>;
export function page(
  pathOrProperties?: string | EventProperties,
  properties?: EventProperties,
): Promise<boolean> {
  if (typeof pathOrProperties === "string") {
    return sendEvent("page_view", properties, pathOrProperties);
  }
  return sendEvent("page_view", pathOrProperties);
}
