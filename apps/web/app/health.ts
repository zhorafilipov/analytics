export type ApiStatus = "healthy" | "degraded" | "unavailable";

export async function getApiStatus(apiUrl: string): Promise<ApiStatus> {
  try {
    const response = await fetch(new URL("/health", apiUrl), {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    const body: unknown = await response.json();

    if (
      typeof body !== "object" ||
      body === null ||
      !("status" in body) ||
      !("database" in body)
    ) {
      return "unavailable";
    }

    if (
      response.status === 200 &&
      body.status === "ok" &&
      body.database === "up"
    ) {
      return "healthy";
    }

    if (
      response.status === 503 &&
      body.status === "error" &&
      body.database === "down"
    ) {
      return "degraded";
    }
  } catch {
    return "unavailable";
  }

  return "unavailable";
}
