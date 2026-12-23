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
