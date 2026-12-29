import type { HotelSearchInput } from "../../schemas/hotel.schema.js";
import { extractRequestId, fetchJson, TravelProviderError } from "../../lib/http.js";

export const APISH_BASE_URL = "https://api.api.sh";
export const APISH_HOTELS_ENDPOINT = "/skyscanner/v1/hotels";

export interface RawHotelFetchResult {
  payload: unknown;
  requestId: string | null;
  durationMs: number;
}

export interface HotelProvider {
  readonly name: string;
  readonly endpoint: string;
  search(input: HotelSearchInput): Promise<RawHotelFetchResult>;
}

export interface ApiShHotelProviderConfig {
  apiKey?: string;
  baseUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

/**
 * Builds query parameters using ONLY documented API.SH GET /skyscanner/v1/hotels parameters.
 * Does not pass `fresh=true` to preserve caching and avoid unnecessary credit consumption.
 */
export function buildHotelSearchUrl(
  input: HotelSearchInput,
  baseUrl: string = APISH_BASE_URL
): URL {
  const url = new URL(APISH_HOTELS_ENDPOINT, baseUrl);
  const childrenCount = input.childrenAges?.length ?? 0;
  const adultsCount = input.guests - childrenCount;

  url.searchParams.set("q", input.destination);
  url.searchParams.set("checkin", input.checkInDate);
  url.searchParams.set("checkout", input.checkOutDate);
  url.searchParams.set("adults", String(adultsCount));
  url.searchParams.set("rooms", String(input.rooms));

  if (input.childrenAges && input.childrenAges.length > 0) {
    url.searchParams.set("children", input.childrenAges.join(","));
  }

  url.searchParams.set("sort", input.sort);
  url.searchParams.set("price_type", input.priceType);
  url.searchParams.set("currency", input.currency);

  if (input.market) {
    url.searchParams.set("market", input.market);
  }

  url.searchParams.set("limit", String(input.limit));

  if (input.offset > 0) {
    url.searchParams.set("offset", String(input.offset));
  }

  return url;
}

export function createApiShHotelProvider(
  config: ApiShHotelProviderConfig = {}
): HotelProvider {
  return {
    name: "api.sh/skyscanner",
    endpoint: APISH_HOTELS_ENDPOINT,

    async search(input: HotelSearchInput): Promise<RawHotelFetchResult> {
      const apiKey = (config.apiKey ?? process.env.APISH_API_KEY)?.trim();
      if (!apiKey) {
        throw new TravelProviderError({
          code: "MISSING_API_KEY",
          statusCode: 503,
          message: "Hotel search provider is not configured (APISH_API_KEY is missing).",
        });
      }

      const url = buildHotelSearchUrl(input, config.baseUrl ?? APISH_BASE_URL);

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
