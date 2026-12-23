export interface AuthCredentials {
  email: string;
  password: string;
}

export interface AuthUser {
  id: string;
  email: string;
}

export type MemberRole = "OWNER" | "ADMIN" | "EDITOR" | "VIEWER";

export interface OrganizationSummary {
  id: string;
  name: string;
  role: MemberRole;
}

export interface RegistrationResult {
  user: AuthUser;
  organization: Pick<OrganizationSummary, "id" | "name">;
  role: "OWNER";
}

export interface CreateProjectInput {
  organizationId: string;
  name: string;
}

export interface ProjectSummary {
  id: string;
  organizationId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectDetails extends ProjectSummary {
  publicKey: string;
}

export type EventPropertyValue = string | number | boolean | null;

export type EventIngestionHeaders = { "X-Project-Key": string };

export interface EventInput {
  eventId: string;
  name: string;
  visitorId: string;
  sessionId: string;
  path: string;
  occurredAt: string;
  properties?: Record<string, EventPropertyValue>;
}

export interface EventReceipt {
  eventId: string;
  status: "stored" | "duplicate";
}
