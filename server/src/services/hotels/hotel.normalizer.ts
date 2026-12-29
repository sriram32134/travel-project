import { z } from "zod";
import {
  hotelSearchResponseSchema,
  type HotelOption,
  type HotelSearchInput,
  type HotelSearchResponse,
} from "../../schemas/hotel.schema.js";
import type { ExternalLink } from "../../schemas/travel-common.schema.js";
import { TravelProviderError } from "../../lib/http.js";
import { APISH_HOTELS_ENDPOINT } from "./hotel.provider.js";

const rawHotelResponseSchema = z
  .object({
    success: z.boolean().optional(),
    error: z.string().optional(),
    entity_id: z.union([z.string(), z.number()]).nullable().optional(),
    place: z.string().nullable().optional(),
    checkin: z.string().nullable().optional(),
    checkout: z.string().nullable().optional(),
    adults: z.number().nullable().optional(),
    rooms: z.number().nullable().optional(),
    children: z.array(z.union([z.number(), z.string()])).optional(),
    market: z.string().nullable().optional(),
    currency: z.string().nullable().optional(),
    sort: z.string().nullable().optional(),
    complete: z.boolean().nullable().optional(),
    total: z.number().nullable().optional(),
    median_price: z.number().nullable().optional(),
    count: z.number().nullable().optional(),
    next_offset: z.number().nullable().optional(),
    hotels: z.array(z.record(z.string(), z.unknown())).optional(),
    cached: z.boolean().nullable().optional(),
    fetched_at: z.string().nullable().optional(),
    credits_used: z.number().nullable().optional(),
  })
  .passthrough();

const DEFAULT_LIMITATIONS = [
  "API.SH /skyscanner/v1/hotels returns property-level search listings and indicative cheapest prices — it does NOT verify room-type inventory, bed counts, or cancellation policies for the requested dates.",
  "Coordinates (lat/lng) are not included in the standard /skyscanner/v1/hotels response.",
  "Partner offers[].price may be null when only a redirect deeplink is provided.",
];

function asString(value: unknown): string | null {
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function asNonNegativeNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function asCoordinate(value: unknown, min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  if (value < min || value > max) return null;
  return value;
}

export function calculateNights(checkInDate: string, checkOutDate: string): number {
  const start = Date.parse(`${checkInDate}T00:00:00Z`);
  const end = Date.parse(`${checkOutDate}T00:00:00Z`);
  return Math.max(1, Math.round((end - start) / 86_400_000));
}

function mapPriceBasis(
  rawPriceType: string | null,
  requestedType: HotelSearchInput["priceType"]
): "per_night" | "total_stay" | "unknown" {
  if (!rawPriceType) {
    return requestedType === "total" ? "total_stay" : "per_night";
  }
  const normalized = rawPriceType.toLowerCase();
  if (normalized === "per_night" || normalized === "night") return "per_night";
  if (normalized === "total" || normalized === "total_stay" || normalized === "stay") {
    return "total_stay";
  }
  return "unknown";
}

function normalizeHotelItem(
  raw: Record<string, unknown>,
  index: number,
  input: HotelSearchInput,
  place: string | null,
  currency: string | null,
  providerName: string
): HotelOption {
  const name = asString(raw.name) ?? `Hotel ${index + 1}`;
  const id = asString(raw.id) ?? `hotel_${input.offset + index}`;
  const starsRaw = asNonNegativeNumber(raw.stars);
  const stars =
    starsRaw !== null && Number.isInteger(starsRaw) && starsRaw >= 0 && starsRaw <= 5
      ? starsRaw
      : null;

  const lat = asCoordinate(raw.lat ?? raw.latitude, -90, 90);
  const lng = asCoordinate(raw.lng ?? raw.lon ?? raw.longitude, -180, 180);
  const hasCoords = lat !== null && lng !== null;

  const priceAmount = asNonNegativeNumber(raw.price);
  const rawPriceType = asString(raw.price_type);
  const basis =
    priceAmount !== null ? mapPriceBasis(rawPriceType, input.priceType) : "unknown";

  const rawOffers = Array.isArray(raw.offers)
    ? raw.offers.filter((o): o is Record<string, unknown> => Boolean(o && typeof o === "object"))
    : [];

  const offers = rawOffers
    .map((offer) => {
      const site = asString(offer.site);
      if (!site) return null;
      const offerPrice = asNonNegativeNumber(offer.price);
      const offerUrl = asString(offer.url);
      return {
        site,
        price: offerPrice,
        currency: offerPrice !== null ? currency : null,
        url: offerUrl,
        verification: offerPrice !== null ? ("live_search" as const) : ("external_link" as const),
      };
    })
    .filter((o): o is NonNullable<typeof o> => o !== null);

  const images = Array.isArray(raw.images)
    ? raw.images.filter((img): img is string => typeof img === "string" && img.startsWith("https://"))
    : [];

  const reviewsRaw = asNonNegativeNumber(raw.reviews);
  const reviewCount = reviewsRaw !== null && Number.isInteger(reviewsRaw) ? reviewsRaw : null;

  return {
    id,
    name,
    stars,
    location: {
      area: asString(raw.area),
      place,
    },
    coordinates: {
      lat: hasCoords ? lat : null,
      lng: hasCoords ? lng : null,
      source: hasCoords ? "provider" : null,
    },
    rating: {
      score: asNonNegativeNumber(raw.rating),
      label: asString(raw.rating_label),
      reviewCount,
      // Do not assume a rating scale when not explicitly provided by the upstream schema.
      scale: null,
    },
    availability: {
      roomInventoryVerified: false,
      status: "unverified_listing",
      rooms: [],
      note: "Property search listing only; specific room types and live availability must be confirmed on the booking site.",
    },
    price: {
      amount: priceAmount,
      priceBeforeDiscount: asNonNegativeNumber(raw.price_before_discount),
      priceWithTaxes: asNonNegativeNumber(raw.price_with_taxes),
      discountPercent: asNonNegativeNumber(raw.discount_percent),
      currency: priceAmount !== null ? currency : null,
      basis,
    },
    images,
    bookingUrl: asString(raw.url),
    offers,
    verification: "unverified_listing",
    provider: providerName,
  };
}

export function normalizeHotelResponse(params: {
  payload: unknown;
  input: HotelSearchInput;
  providerName: string;
  requestId: string | null;
  durationMs: number;
  usedFallbackMarket?: boolean;
}): HotelSearchResponse {
  const { payload, input, providerName, requestId, durationMs, usedFallbackMarket } = params;

  const parsed = rawHotelResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new TravelProviderError({
      code: "MALFORMED_RESPONSE",
      statusCode: 502,
      message: "Hotel provider returned an unexpected response structure.",
    });
  }

  const data = parsed.data;
  if (data.success === false) {
    throw new TravelProviderError({
      code: "UPSTREAM_ERROR",
      statusCode: 502,
      message: data.error || "Hotel provider reported an error.",
    });
  }

  if (!Array.isArray(data.hotels)) {
    throw new TravelProviderError({
      code: "MALFORMED_RESPONSE",
      statusCode: 502,
      message: "Hotel provider response is missing the hotels list.",
    });
  }

  const place = asString(data.place);
  const currency = asString(data.currency) ?? input.currency;
  const warnings: string[] = [];

  if (usedFallbackMarket && data.market) {
    warnings.push(
      `Destination market could not be inferred; used fallback market "${data.market}".`
    );
  } else if (!input.market && !usedFallbackMarket && data.market && data.market !== "IN") {
    warnings.push(
      `No market was specified; provider defaulted to market "${data.market}".`
    );
  }

  const isIncomplete = data.complete === false;
  if (isIncomplete) {
    warnings.push("Provider returned partial hotel results (complete=false).");
  }

  const hotels = data.hotels.map((item, idx) =>
    normalizeHotelItem(item, idx, input, place, currency, providerName)
  );

  const missingPrices = hotels.filter((h) => h.price.amount === null).length;
  if (missingPrices > 0) {
    warnings.push(`${missingPrices} hotel listing(s) did not include a price.`);
  }

  const externalLinks: ExternalLink[] = [];
  for (const hotel of hotels) {
    if (hotel.bookingUrl) {
      externalLinks.push({
        title: `${hotel.name} (Skyscanner)`,
        provider: "Skyscanner",
        url: hotel.bookingUrl,
        linkType: "property_page",
        verification: "external_link",
      });
    }
  }

  const total = asNonNegativeNumber(data.total);
  const count = asNonNegativeNumber(data.count) ?? hotels.length;
  const nextOffset = asNonNegativeNumber(data.next_offset);

  const resolvedChildren = Array.isArray(data.children)
    ? data.children
        .map((c) => Number(c))
        .filter((n) => Number.isInteger(n) && n >= 0)
    : [];

  const status: HotelSearchResponse["status"] =
    hotels.length > 0 ? "ok" : isIncomplete ? "incomplete" : "empty";

  return hotelSearchResponseSchema.parse({
    success: true,
    status,
    verification: hotels.length > 0 ? "unverified_listing" : "unavailable",
    query: input,
    nights: calculateNights(input.checkInDate, input.checkOutDate),
    resolvedSearch: {
      entityId: asString(data.entity_id),
      place,
      checkInDate: asString(data.checkin),
      checkOutDate: asString(data.checkout),
      adults: asNonNegativeNumber(data.adults),
      rooms: asNonNegativeNumber(data.rooms),
      childrenAges: resolvedChildren,
      market: asString(data.market),
      currency: asString(data.currency),
      sort: asString(data.sort),
      complete: typeof data.complete === "boolean" ? data.complete : null,
      medianPrice: asNonNegativeNumber(data.median_price),
    },
    hotels,
    externalLinks,
    pagination: {
      total: total !== null ? Math.trunc(total) : null,
      offset: input.offset,
      count: Math.trunc(count),
      nextOffset: nextOffset !== null ? Math.trunc(nextOffset) : null,
      hasMore: nextOffset !== null,
    },
    warnings,
    limitations: DEFAULT_LIMITATIONS,
    meta: {
      provider: providerName,
      endpoint: APISH_HOTELS_ENDPOINT,
      cached: typeof data.cached === "boolean" ? data.cached : null,
      fetchedAt: asString(data.fetched_at),
      creditsUsed: asNonNegativeNumber(data.credits_used),
      requestId,
      durationMs,
    },
  });
}

export function buildEmptyHotelResponse(params: {
  input: HotelSearchInput;
  providerName: string;
  warning: string;
  requestId?: string | null;
  durationMs?: number;
}): HotelSearchResponse {
  return hotelSearchResponseSchema.parse({
    success: true,
    status: "empty",
    verification: "unavailable",
    query: params.input,
    nights: calculateNights(params.input.checkInDate, params.input.checkOutDate),
    resolvedSearch: {
      entityId: null,
      place: null,
      checkInDate: params.input.checkInDate,
      checkOutDate: params.input.checkOutDate,
      adults: params.input.guests - (params.input.childrenAges?.length ?? 0),
      rooms: params.input.rooms,
      childrenAges: params.input.childrenAges ?? [],
      market: params.input.market ?? null,
      currency: params.input.currency,
      sort: params.input.sort,
      complete: null,
      medianPrice: null,
    },
    hotels: [],
    externalLinks: [],
    pagination: {
      total: 0,
      offset: params.input.offset,
      count: 0,
      nextOffset: null,
      hasMore: false,
    },
    warnings: [params.warning],
    limitations: DEFAULT_LIMITATIONS,
    meta: {
      provider: params.providerName,
      endpoint: APISH_HOTELS_ENDPOINT,
      cached: null,
      fetchedAt: null,
      creditsUsed: null,
      requestId: params.requestId ?? null,
      durationMs: params.durationMs ?? 0,
    },
  });
}
