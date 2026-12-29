import type { HotelSearchInput } from "../../schemas/hotel.schema.js";
import { extractRequestId, fetchJson, TravelProviderError } from "../../lib/http.js";

export const APISH_BASE_URL = "https://api.api.sh";
export const APISH_HOTELS_ENDPOINT = "/skyscanner/v1/hotels";

export interface RawHotelFetchResult {
  payload: unknown;
  requestId: string | null;
  durationMs: number;
  resolvedMarket: string;
  usedFallbackMarket: boolean;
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

interface MarketRule {
  market: string;
  patterns: RegExp[];
}

/**
 * Destination-aware market selection (strictly separate from currency!).
 * Never infers market from currency (e.g., INR does not imply market=IN).
 */
const DESTINATION_MARKET_RULES: MarketRule[] = [
  {
    market: "IN",
    patterns: [
      /\bindia\b/i,
      /\b(new\s+delhi|delhi|mumbai|bombay|goa|bengaluru|bangalore|hyderabad|chennai|kolkata|jaipur|agra|udaipur|manali|rishikesh|kochi|cochin|kerala|mysuru|mysore|varanasi|amritsar|jodhpur|jaisalmer|pune|ahmedabad|srinagar|shimla|ooty|munnar|darjeeling|coorg|kodagu|hampi|kanyakumari|konark|aurangabad|nandi\s+hills|kashmir|ladakh|leh)\b/i,
    ],
  },
  {
    market: "AE",
    patterns: [
      /\b(uae|united\s+arab\s+emirates|dubai|abu\s+dhabi|sharjah|ajman)\b/i,
    ],
  },
  {
    market: "GB",
    patterns: [
      /\b(united\s+kingdom|great\s+britain|\buk\b|england|scotland|wales|london|edinburgh|manchester|birmingham|glasgow|oxford|cambridge)\b/i,
    ],
  },
  {
    market: "US",
    patterns: [
      /\b(united\s+states|\busa\b|america|new\s+york|nyc|los\s+angeles|san\s+francisco|chicago|miami|las\s+vegas|seattle|boston|washington\s*d\.?c\.?|orlando|austin|hawaii)\b/i,
    ],
  },
  {
    market: "JP",
    patterns: [
      /\b(japan|tokyo|kyoto|osaka|hokkaido|sapporo|hiroshima|fukuoka|nagoya|nara|okinawa)\b/i,
    ],
  },
  {
    market: "FR",
    patterns: [/\b(france|paris|nice|lyon|marseille|bordeaux)\b/i],
  },
  {
    market: "IT",
    patterns: [/\b(italy|rome|milan|venice|florence|naples|amalfi)\b/i],
  },
  {
    market: "AU",
    patterns: [/\b(australia|sydney|melbourne|brisbane|perth|adelaide)\b/i],
  },
  {
    market: "SG",
    patterns: [/\b(singapore)\b/i],
  },
  {
    market: "TH",
    patterns: [/\b(thailand|bangkok|phuket|chiang\s+mai|krabi|pattaya)\b/i],
  },
];

export const DEFAULT_FALLBACK_MARKET = "US";

export function resolveHotelMarket(destination: string): {
  market: string;
  usedFallback: boolean;
} {
  const normalized = destination.trim();
  for (const rule of DESTINATION_MARKET_RULES) {
    if (rule.patterns.some((re) => re.test(normalized))) {
      return { market: rule.market, usedFallback: false };
    }
  }
  return { market: DEFAULT_FALLBACK_MARKET, usedFallback: true };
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
  const market = input.market ?? resolveHotelMarket(input.destination).market;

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
  url.searchParams.set("market", market);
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

      const marketInfo = input.market
        ? { market: input.market, usedFallback: false }
        : resolveHotelMarket(input.destination);

      const url = buildHotelSearchUrl(
        { ...input, market: marketInfo.market },
        config.baseUrl ?? APISH_BASE_URL
      );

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
        resolvedMarket: marketInfo.market,
        usedFallbackMarket: marketInfo.usedFallback,
      };
    },
  };
}
