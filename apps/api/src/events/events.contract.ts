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
  maxAgeMs: 7 * 24 * 60 * 60 * 1000,
  maxFutureMs: 5 * 60 * 1000,
  requestsPerWindow: 120,
  rateWindowMs: 60 * 1000,
} as const;
