import type { EventIngestionHeaders } from "@repo/shared";

export const EVENT_KEY_HEADER: keyof EventIngestionHeaders = "X-Project-Key";
export const PROJECT_KEY_SECURITY_SCHEME = "projectKey";

export const EVENT_LIMITS = {
  nameLength: 64,
  pathLength: 2048,
  propertyCount: 20,
  propertyNameLength: 64,
  propertyStringLength: 256,
  bodyBytes: 32 * 1024,
} as const;
