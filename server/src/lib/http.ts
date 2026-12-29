export type TravelProviderErrorCode =
  | "MISSING_API_KEY"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "INSUFFICIENT_CREDITS"
  | "NOT_FOUND"
  | "RATE_LIMITED"
  | "PROVIDER_UNAVAILABLE"
  | "UPSTREAM_ERROR"
  | "TIMEOUT"
  | "NETWORK_ERROR"
  | "MALFORMED_RESPONSE";

export class TravelProviderError extends Error {
  public readonly code: TravelProviderErrorCode;
  public readonly statusCode: number;
  public readonly upstreamStatus: number | null;
  public readonly retryable: boolean;

  constructor(options: {
    code: TravelProviderErrorCode;
    message: string;
    statusCode?: number;
    upstreamStatus?: number | null;
    retryable?: boolean;
  }) {
    super(options.message);
    this.name = "TravelProviderError";
    this.code = options.code;
    this.statusCode = options.statusCode ?? 502;
    this.upstreamStatus = options.upstreamStatus ?? null;
    this.retryable = options.retryable ?? false;
  }
}

export interface HttpJsonResponse<T = unknown> {
  data: T;
  status: number;
  headers: Headers;
  durationMs: number;
}

export interface FetchJsonOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const DEFAULT_TIMEOUT_MS = Number(process.env.TRAVEL_API_TIMEOUT_MS) || 45_000;

export function getApiShTimeoutMs(): number {
  const parsed = Number(process.env.TRAVEL_API_TIMEOUT_MS);
  if (Number.isFinite(parsed) && parsed >= 1_000 && parsed <= 120_000) {
    return parsed;
  }
  return DEFAULT_TIMEOUT_MS;
}

export function extractRequestId(headers: Headers): string | null {
  return (
    headers.get("x-request-id") ??
    headers.get("request-id") ??
    headers.get("cf-ray") ??
    null
  );
}

/**
 * Safely extracts an upstream error message without leaking API keys or stack traces.
 */
function parseErrorMessage(bodyText: string, fallback: string): string {
  if (!bodyText) return fallback;
  try {
    const parsed = JSON.parse(bodyText) as { error?: unknown; message?: unknown };
    if (typeof parsed.error === "string" && parsed.error.trim()) {
      return parsed.error.trim().slice(0, 240);
    }
    if (typeof parsed.message === "string" && parsed.message.trim()) {
      return parsed.message.trim().slice(0, 240);
    }
  } catch {
    // Non-JSON error response; fall through to generic message.
  }
  return fallback;
}

function mapStatusToError(status: number, bodyText: string): TravelProviderError {
  switch (status) {
    case 401:
      return new TravelProviderError({
        code: "UNAUTHORIZED",
        statusCode: 502,
        upstreamStatus: 401,
        message: parseErrorMessage(bodyText, "API.SH authentication failed (invalid API key)."),
      });
    case 402:
      return new TravelProviderError({
        code: "INSUFFICIENT_CREDITS",
        statusCode: 503,
        upstreamStatus: 402,
        message: parseErrorMessage(bodyText, "API.SH account has insufficient credits."),
      });
    case 403:
      return new TravelProviderError({
        code: "FORBIDDEN",
        statusCode: 502,
        upstreamStatus: 403,
        message: parseErrorMessage(bodyText, "Access to this API.SH endpoint is forbidden."),
      });
    case 404:
      return new TravelProviderError({
        code: "NOT_FOUND",
        statusCode: 200,
        upstreamStatus: 404,
        message: parseErrorMessage(bodyText, "No results found for the requested query."),
      });
    case 429:
      return new TravelProviderError({
        code: "RATE_LIMITED",
        statusCode: 429,
        upstreamStatus: 429,
        retryable: true,
        message: parseErrorMessage(bodyText, "API.SH rate limit exceeded. Please try again later."),
      });
    case 503:
      return new TravelProviderError({
        code: "PROVIDER_UNAVAILABLE",
        statusCode: 503,
        upstreamStatus: 503,
        retryable: true,
        message: parseErrorMessage(bodyText, "Upstream travel provider is temporarily unavailable."),
      });
    default:
      return new TravelProviderError({
        code: "UPSTREAM_ERROR",
        statusCode: 502,
        upstreamStatus: status,
        retryable: status >= 500,
        message: parseErrorMessage(bodyText, `Upstream travel provider returned HTTP ${status}.`),
      });
  }
}

/**
 * Fetches JSON with AbortSignal.timeout and consistent provider error mapping.
 * Never logs request headers or API keys.
 */
export async function fetchJson<T = unknown>(
  url: string | URL,
  options: FetchJsonOptions = {}
): Promise<HttpJsonResponse<T>> {
  const timeoutMs = options.timeoutMs ?? getApiShTimeoutMs();
  const fetchFn = options.fetchImpl ?? fetch;
  const startedAt = Date.now();

  let response: Response;
  try {
    response = await fetchFn(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...options.headers,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new TravelProviderError({
        code: "TIMEOUT",
        statusCode: 504,
        retryable: true,
        message: `Travel provider request timed out after ${timeoutMs}ms.`,
      });
    }

    throw new TravelProviderError({
      code: "NETWORK_ERROR",
      statusCode: 502,
      retryable: true,
      message: "Unable to reach the travel provider.",
    });
  }

  const durationMs = Date.now() - startedAt;

  let bodyText: string;
  try {
    bodyText = await response.text();
  } catch {
    throw new TravelProviderError({
      code: "MALFORMED_RESPONSE",
      statusCode: 502,
      upstreamStatus: response.status,
      message: "Failed to read response body from travel provider.",
    });
  }

  if (!response.ok) {
    throw mapStatusToError(response.status, bodyText);
  }

  if (!bodyText.trim()) {
    throw new TravelProviderError({
      code: "MALFORMED_RESPONSE",
      statusCode: 502,
      upstreamStatus: response.status,
      message: "Travel provider returned an empty response body.",
    });
  }

  let data: T;
  try {
    data = JSON.parse(bodyText) as T;
  } catch {
    throw new TravelProviderError({
      code: "MALFORMED_RESPONSE",
      statusCode: 502,
      upstreamStatus: response.status,
      message: "Travel provider returned malformed JSON.",
    });
  }

  return {
    data,
    status: response.status,
    headers: response.headers,
    durationMs,
  };
}
