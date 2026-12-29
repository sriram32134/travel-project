import type { FlightSearchInput } from "../../schemas/flight.schema.js";
import { extractRequestId, fetchJson, TravelProviderError } from "../../lib/http.js";

export const APISH_BASE_URL = "https://api.api.sh";
export const APISH_FLIGHTS_ENDPOINT = "/booking/v1/flights";

export interface RawFlightFetchResult {
  payload: unknown;
  requestId: string | null;
  durationMs: number;
}

export interface FlightProvider {
  readonly name: string;
  readonly endpoint: string;
  search(input: FlightSearchInput): Promise<RawFlightFetchResult>;
}

export interface ApiShFlightProviderConfig {
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Builds query parameters using ONLY documented API.SH GET /booking/v1/flights parameters.
 * Does not pass `fresh=true` to preserve caching and avoid unnecessary credit consumption.
 */
export function buildFlightSearchUrl(
  input: FlightSearchInput,
  baseUrl: string = APISH_BASE_URL
): URL {
  const url = new URL(APISH_FLIGHTS_ENDPOINT, baseUrl);
  const childrenCount = input.childrenAges?.length ?? 0;
  const adultsCount = input.passengers - childrenCount;

  url.searchParams.set("from", input.origin);
  url.searchParams.set("to", input.destination);
  url.searchParams.set("depart", input.departureDate);

  if (input.returnDate) {
    url.searchParams.set("return", input.returnDate);
  }

  url.searchParams.set("adults", String(adultsCount));

  if (input.childrenAges && input.childrenAges.length > 0) {
    url.searchParams.set("children", input.childrenAges.join(","));
  }

  url.searchParams.set("cabin", input.cabinClass);
  url.searchParams.set("sort", input.sort);

  if (input.maxStops !== undefined) {
    url.searchParams.set("stops", String(input.maxStops));
  }

  if (input.airlines && input.airlines.length > 0) {
    url.searchParams.set("airlines", input.airlines.join(","));
  }

  url.searchParams.set("currency", input.currency);

  if (input.offset > 0) {
    url.searchParams.set("offset", String(input.offset));
  }

  return url;
}

export function createApiShFlightProvider(
  config: ApiShFlightProviderConfig = {}
): FlightProvider {
  return {
    name: "api.sh/booking",
    endpoint: APISH_FLIGHTS_ENDPOINT,

    async search(input: FlightSearchInput): Promise<RawFlightFetchResult> {
      const apiKey = (config.apiKey ?? process.env.APISH_API_KEY)?.trim();
      if (!apiKey) {
        throw new TravelProviderError({
          code: "MISSING_API_KEY",
          statusCode: 503,
          message: "Flight search provider is not configured (APISH_API_KEY is missing).",
        });
      }

      const url = buildFlightSearchUrl(input, config.baseUrl ?? APISH_BASE_URL);

      const response = await fetchJson<unknown>(url, {
        headers: {
          "x-api-key": apiKey,
        },
        timeoutMs: config.timeoutMs,
        fetchImpl: config.fetchImpl,
      });

      return {
        payload: response.data,
        requestId: extractRequestId(response.headers),
        durationMs: response.durationMs,
      };
    },
  };
}
