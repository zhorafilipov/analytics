import type { EventInput, EventReceipt } from "@repo/shared";
import { getProjectState, randomId } from "./project-state.js";
import type { ProjectState } from "./project-state.js";

export interface SdkOptions {
  apiUrl: string;
  projectKey: string;
}

export type EventProperties = NonNullable<EventInput["properties"]>;

interface SdkState {
  endpoint: string;
  projectKey: string;
  project: ProjectState;
}

let state: SdkState | undefined;

/** Configure the SDK. No event is sent during initialization. */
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
    state = {
      endpoint,
      projectKey: options.projectKey,
      project: getProjectState(endpoint, options.projectKey),
    };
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

/** Send an event. Returns false if the API does not acknowledge delivery. */
export async function track(
  name: string,
  properties?: EventProperties,
): Promise<boolean> {
  if (!state || typeof window === "undefined") return false;
  const { endpoint, projectKey, project } = state;
  try {
    if (!project.isTrackingEnabled()) return false;
    const now = Date.now();
    const { visitorId, sessionId } = project.recordActivity(now);
    const event: EventInput = {
      eventId: randomId(),
      name,
      visitorId,
      sessionId,
      path: window.location.pathname,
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

/** Send a page_view for the current browser path. */
export function page(properties?: EventProperties): Promise<boolean> {
  return track("page_view", properties);
}
