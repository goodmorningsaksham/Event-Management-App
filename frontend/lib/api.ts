/**
 * Backend API Client
 * Wraps all requests with auth headers, error parsing, and URL formatting.
 */

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

export interface ApiError {
  status: number;
  message: string;
  detail?: string;
}

export async function fetchApi<T>(
  endpoint: string,
  options: RequestInit & { token?: string | null; idempotencyKey?: string } = {}
): Promise<T> {
  const { token, idempotencyKey, headers: customHeaders, ...restOptions } = options;

  const headers = new Headers(customHeaders);
  headers.set("Content-Type", "application/json");

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (idempotencyKey) {
    headers.set("X-Idempotency-Key", idempotencyKey);
  }

  const url = endpoint.startsWith("http") ? endpoint : `${API_BASE_URL}${endpoint}`;

  try {
    const res = await fetch(url, {
      ...restOptions,
      headers,
    });

    if (!res.ok) {
      let errorDetail = "An unexpected error occurred.";
      try {
        const errorJson = await res.json();
        errorDetail = errorJson.detail || errorJson.message || errorDetail;
      } catch {
        errorDetail = res.statusText || errorDetail;
      }

      const error: ApiError = {
        status: res.status,
        message: errorDetail,
      };
      throw error;
    }

    // Handle 204 No Content
    if (res.status === 204) {
      return {} as T;
    }

    return await res.json();
  } catch (err: any) {
    if (err.status) {
      throw err;
    }
    // Network failure
    throw {
      status: 0,
      message: "Unable to connect to the society server. Please check your connection.",
    } as ApiError;
  }
}
