import type { EventInput, EventReceipt } from "@repo/shared";

export interface SdkOptions {
  apiUrl: string;
  projectKey: string;
}

export type EventProperties = NonNullable<EventInput["properties"]>;

interface SdkState {
  endpoint: string;
  projectKey: string;
  visitorId: string;
  sessionId: string;
}

let state: SdkState | undefined;

function randomId(): string {
  const bytes = window.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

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
    if (state?.endpoint === endpoint && state.projectKey === options.projectKey)
      return true;

    state = {
      endpoint,
      projectKey: options.projectKey,
      visitorId: randomId(),
      sessionId: randomId(),
    };
    return true;
  } catch {
    state = undefined;
    return false;
  }
}

/** Send an event. Returns false if the API does not acknowledge delivery. */
export async function track(
  name: string,
  properties?: EventProperties,
): Promise<boolean> {
  if (!state || typeof window === "undefined") return false;
  const { endpoint, projectKey, visitorId, sessionId } = state;
  try {
    const event: EventInput = {
      eventId: randomId(),
      name,
      visitorId,
      sessionId,
      path: window.location.pathname,
      occurredAt: new Date().toISOString(),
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
