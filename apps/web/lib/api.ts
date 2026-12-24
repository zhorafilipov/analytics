import type {
  AuthCredentials,
  AuthUser,
  CreateProjectInput,
  OrganizationSummary,
  ProjectDetails,
  ProjectSummary,
  RegistrationResult,
} from "@repo/shared";

export const apiUrl =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3002";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function errorMessage(error: unknown) {
  return error instanceof ApiError
    ? error.message
    : "Something went wrong. Please try again.";
}

export function isUnauthorized(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isUser(value: unknown): value is AuthUser {
  return (
    isObject(value) &&
    typeof value.id === "string" &&
    typeof value.email === "string"
  );
}

function isOrganization(value: unknown): value is OrganizationSummary {
  return (
    isObject(value) &&
    typeof value.id === "string" &&
    typeof value.name === "string" &&
    typeof value.role === "string" &&
    ["OWNER", "ADMIN", "EDITOR", "VIEWER"].includes(value.role)
  );
}

function isRegistration(value: unknown): value is RegistrationResult {
  return (
    isObject(value) &&
    isUser(value.user) &&
    isObject(value.organization) &&
    typeof value.organization.id === "string" &&
    typeof value.organization.name === "string" &&
    value.role === "OWNER"
  );
}

function isProject(value: unknown): value is ProjectSummary {
  return (
    isObject(value) &&
    typeof value.id === "string" &&
    typeof value.organizationId === "string" &&
    typeof value.name === "string" &&
    typeof value.createdAt === "string" &&
    Number.isFinite(Date.parse(value.createdAt)) &&
    typeof value.updatedAt === "string" &&
    Number.isFinite(Date.parse(value.updatedAt))
  );
}

function isProjectDetails(value: unknown): value is ProjectDetails {
  return (
    isProject(value) &&
    "publicKey" in value &&
    typeof value.publicKey === "string"
  );
}

function isOrganizationList(value: unknown): value is OrganizationSummary[] {
  return Array.isArray(value) && value.every(isOrganization);
}

function isProjectList(value: unknown): value is ProjectSummary[] {
  return Array.isArray(value) && value.every(isProject);
}

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  signal?: AbortSignal;
}

async function request(path: string, options: RequestOptions = {}) {
  const method = options.method ?? "GET";
  const headers = new Headers({ Accept: "application/json" });
  if (method === "POST") headers.set("X-CSRF-Protection", "1");
  if (options.body !== undefined)
    headers.set("Content-Type", "application/json");

  const timeout = AbortSignal.timeout(10000);
  const signal = options.signal
    ? AbortSignal.any([options.signal, timeout])
    : timeout;
  let response: Response;
  try {
    response = await fetch(new URL(path, apiUrl), {
      method,
      headers,
      credentials: "include",
      cache: "no-store",
      body:
        options.body === undefined ? undefined : JSON.stringify(options.body),
      signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiError(0, "Unable to reach the API. Please try again.");
  }

  const body: unknown =
    response.status === 204
      ? null
      : await response.json().catch(() => undefined);
  if (!response.ok) {
    let message =
      response.status >= 500
        ? "The API is temporarily unavailable."
        : "The request could not be completed.";
    if (response.status < 500 && isObject(body)) {
      if (typeof body.message === "string") message = body.message;
      else if (
        Array.isArray(body.message) &&
        body.message.every((item) => typeof item === "string")
      )
        message = body.message.join(". ");
    }
    throw new ApiError(response.status, message);
  }

  return body;
}

async function read<T>(
  path: string,
  validate: (value: unknown) => value is T,
  options?: RequestOptions,
): Promise<T> {
  const result = await request(path, options);
  if (!validate(result))
    throw new ApiError(0, "The API returned an unexpected response.");
  return result;
}

export const api = {
  register: (credentials: AuthCredentials) =>
    read("/auth/register", isRegistration, {
      method: "POST",
      body: credentials,
    }),
  login: (credentials: AuthCredentials) =>
    read("/auth/login", isUser, { method: "POST", body: credentials }),
  me: (signal?: AbortSignal) => read("/auth/me", isUser, { signal }),
  logout: async () => {
    const result = await request("/auth/logout", { method: "POST" });
    if (result !== null)
      throw new ApiError(0, "The API returned an unexpected response.");
  },
  organizations: (signal?: AbortSignal) =>
    read("/organizations", isOrganizationList, { signal }),
  projects: (signal?: AbortSignal) =>
    read("/projects", isProjectList, { signal }),
  project: (id: string, signal?: AbortSignal) =>
    read(`/projects/${encodeURIComponent(id)}`, isProjectDetails, { signal }),
  createProject: (input: CreateProjectInput) =>
    read("/projects", isProjectDetails, { method: "POST", body: input }),
  rotateKey: (id: string) =>
    read(`/projects/${encodeURIComponent(id)}/rotate-key`, isProjectDetails, {
      method: "POST",
    }),
};
