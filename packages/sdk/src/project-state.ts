const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const uuidV4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u;

interface Identifiers {
  visitorId: string;
  sessionId: string;
  lastActivity: number;
}

class StorageSlot {
  private value: string | null = null;
  private persistent = true;

  constructor(private readonly key: string) {}

  read(): string | null {
    if (this.persistent) {
      try {
        this.value = window.localStorage.getItem(this.key);
      } catch {
        this.persistent = false;
      }
    }
    return this.value;
  }

  write(value: string | null): void {
    this.value = value;
    if (!this.persistent) return;
    try {
      if (value === null) window.localStorage.removeItem(this.key);
      else window.localStorage.setItem(this.key, value);
    } catch {
      this.persistent = false;
    }
  }
}

export function randomId(): string {
  const bytes = window.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function isId(value: unknown): value is string {
  return typeof value === "string" && value.length === 36 && uuidV4.test(value);
}

function parseIdentifiers(value: string | null): Partial<Identifiers> | null {
  if (value === null) return null;
  try {
    return JSON.parse(value) as Partial<Identifiers> | null;
  } catch {
    return null;
  }
}

export class ProjectState {
  private readonly identifiers: StorageSlot;
  private readonly optOut: StorageSlot;

  constructor(scope: string) {
    this.identifiers = new StorageSlot(`${scope}:ids`);
    this.optOut = new StorageSlot(`${scope}:disabled`);
  }

  isTrackingEnabled(): boolean {
    return this.optOut.read() === null;
  }

  setTrackingEnabled(enabled: boolean): void {
    this.optOut.write(enabled ? null : "1");
  }

  resetIdentifiers(): void {
    this.identifiers.write(null);
  }

  recordActivity(now: number): Identifiers {
    const stored = parseIdentifiers(this.identifiers.read());
    const visitorId = isId(stored?.visitorId) ? stored.visitorId : randomId();
    const sessionId =
      stored?.visitorId === visitorId &&
      isId(stored.sessionId) &&
      typeof stored.lastActivity === "number" &&
      stored.lastActivity >= 0 &&
      stored.lastActivity <= now &&
      now - stored.lastActivity < SESSION_TIMEOUT_MS
        ? stored.sessionId
        : randomId();
    const identifiers = { visitorId, sessionId, lastActivity: now };
    this.identifiers.write(JSON.stringify(identifiers));
    return identifiers;
  }
}

const projects = new Map<string, ProjectState>();

export function getProjectState(
  endpoint: string,
  projectKey: string,
): ProjectState {
  const scope = `saas-analytics:${encodeURIComponent(endpoint)}:${projectKey}`;
  const existing = projects.get(scope);
  if (existing) return existing;
  const project = new ProjectState(scope);
  projects.set(scope, project);
  return project;
}
