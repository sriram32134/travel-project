import { z } from "zod";
import {
  flightSearchResponseSchema,
  type FlightLeg,
  type FlightOption,
  type FlightSearchInput,
  type FlightSearchResponse,
  type FlightSegment,
} from "../../schemas/flight.schema.js";
import type { ExternalLink } from "../../schemas/travel-common.schema.js";
import { TravelProviderError } from "../../lib/http.js";
import { APISH_FLIGHTS_ENDPOINT } from "./flight.provider.js";

const moneyUnitsSchema = z
  .object({
    currencyCode: z.string().optional(),
    units: z.number().optional(),
    nanos: z.number().optional(),
  })
  .passthrough();

const rawFlightResponseSchema = z
  .object({
    success: z.boolean().optional(),
    error: z.string().optional(),
    from: z.string().nullable().optional(),
    to: z.string().nullable().optional(),
    depart: z.string().nullable().optional(),
    return: z.string().nullable().optional(),
    adults: z.number().nullable().optional(),
    children: z.array(z.union([z.number(), z.string()])).optional(),
    cabin: z.string().nullable().optional(),
    sort: z.string().nullable().optional(),
    url: z.string().nullable().optional(),
    total: z.number().nullable().optional(),
    offset: z.number().nullable().optional(),
    count: z.number().nullable().optional(),
    next_offset: z.number().nullable().optional(),
    items: z.array(z.record(z.string(), z.unknown())).optional(),
    aggregation: z.record(z.string(), z.unknown()).nullable().optional(),
    baggage_policies: z.array(z.record(z.string(), z.unknown())).optional(),
    cached: z.boolean().nullable().optional(),
    fetched_at: z.string().nullable().optional(),
    credits_used: z.number().nullable().optional(),
  })
  .passthrough();

function asString(value: unknown): string | null {
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function asNonNegativeNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function formatDuration(seconds: number | null): string | null {
  if (seconds === null || seconds < 0) return null;
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
}

function parseMoneyUnits(raw: unknown): { amount: number; currency: string } | null {
  const parsed = moneyUnitsSchema.safeParse(raw);
  if (!parsed.success) return null;
  const { currencyCode, units, nanos } = parsed.data;
  if (!currencyCode || typeof units !== "number") return null;
  const amount = Number((units + (typeof nanos === "number" ? nanos : 0) / 1e9).toFixed(2));
  if (!Number.isFinite(amount) || amount < 0) return null;
  return { amount, currency: currencyCode };
}

function normalizeLeg(raw: Record<string, unknown>): FlightLeg {
  const carrier =
    raw.carrier && typeof raw.carrier === "object"
      ? (raw.carrier as Record<string, unknown>)
      : null;
  const operating =
    raw.operating_carrier && typeof raw.operating_carrier === "object"
      ? (raw.operating_carrier as Record<string, unknown>)
      : null;

  return {
    flightNumber: asString(raw.flight_number ?? raw.flightNumber),
    carrierCode: asString(raw.carrier_code ?? raw.carrierCode ?? carrier?.code ?? carrier?.iataCode),
    carrierName: asString(raw.carrier_name ?? raw.carrierName ?? raw.airline ?? carrier?.name),
    operatingCarrierCode: asString(
      raw.operating_carrier_code ?? raw.operatingCarrierCode ?? operating?.code ?? operating?.iataCode
    ),
    operatingCarrierName: asString(
      raw.operating_carrier_name ?? raw.operatingCarrierName ?? operating?.name
    ),
    cabin: asString(raw.cabin ?? raw.cabin_class ?? raw.cabinClass),
    fromCode: asString(raw.from ?? raw.departure_airport ?? raw.origin),
    toCode: asString(raw.to ?? raw.arrival_airport ?? raw.destination),
    departure: asString(raw.departure ?? raw.departure_time),
    arrival: asString(raw.arrival ?? raw.arrival_time),
    durationSeconds: asNonNegativeNumber(raw.duration_seconds ?? raw.durationSeconds),
  };
}

function normalizeSegment(raw: Record<string, unknown>): FlightSegment {
  const rawLegs = Array.isArray(raw.legs)
    ? raw.legs.filter((l): l is Record<string, unknown> => Boolean(l && typeof l === "object"))
    : [];
  const legs = rawLegs.map(normalizeLeg);
  const durationSeconds = asNonNegativeNumber(raw.duration_seconds ?? raw.durationSeconds);

  const airlines = Array.from(
    new Set(
      legs
        .map((l) => l.carrierName ?? l.carrierCode)
        .filter((name): name is string => Boolean(name))
    )
  );

  const rawStops = asNonNegativeNumber(raw.stops);
  const stops = rawStops !== null && Number.isInteger(rawStops) ? rawStops : null;

  return {
    fromCode: asString(raw.from),
    fromName: asString(raw.from_name),
    fromCity: asString(raw.from_city),
    toCode: asString(raw.to),
    toName: asString(raw.to_name),
    toCity: asString(raw.to_city),
    departure: asString(raw.departure),
    arrival: asString(raw.arrival),
    durationSeconds,
    durationText: formatDuration(durationSeconds),
    stops,
    airlines,
    legs,
    cabinLuggage: Array.isArray(raw.cabin_luggage)
      ? raw.cabin_luggage.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
      : [],
    checkedLuggage: Array.isArray(raw.checked_luggage)
      ? raw.checked_luggage.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === "object"))
      : [],
  };
}

function normalizeFlightItem(
  raw: Record<string, unknown>,
  index: number,
  input: FlightSearchInput,
  searchUrl: string | null,
  providerName: string
): FlightOption {
  const rawSegments = Array.isArray(raw.segments)
    ? raw.segments.filter((s): s is Record<string, unknown> => Boolean(s && typeof s === "object"))
    : [];
  const segments = rawSegments.map(normalizeSegment);

  const firstSegment = segments[0];
  const lastSegment = segments[segments.length - 1];

  const allAirlines = Array.from(new Set(segments.flatMap((s) => s.airlines)));
  const airline = allAirlines.length > 0 ? allAirlines.join(", ") : null;

  const knownDurations = segments.map((s) => s.durationSeconds);
  const durationSeconds =
    knownDurations.length > 0 && knownDurations.every((d): d is number => d !== null)
      ? knownDurations.reduce((sum, d) => sum + d, 0)
      : null;

  const knownStops = segments.map((s) => s.stops);
  const stops =
    knownStops.length > 0 && knownStops.every((s): s is number => s !== null)
      ? knownStops.reduce((sum, s) => sum + s, 0)
      : null;

  const priceAmount = asNonNegativeNumber(raw.price);
  const currency = asString(raw.currency) ?? (priceAmount !== null ? input.currency : null);

  const token = asString(raw.token);
  const id = token ? `flight_${token.slice(0, 16)}_${index}` : `flight_${input.offset + index}`;

  const directUrl = asString(raw.booking_url ?? raw.url);
  const bookingUrl = directUrl ?? searchUrl;
  const bookingUrlType = directUrl ? "direct_offer" : searchUrl ? "search_results" : "none";

  return {
    id,
    token,
    tripType: asString(raw.trip_type),
    brandedFare: asString(raw.branded_fare),
    airline,
    departureTime: firstSegment?.departure ?? null,
    arrivalTime: lastSegment?.arrival ?? null,
    departureAirport: firstSegment?.fromCode ?? null,
    arrivalAirport: lastSegment?.toCode ?? null,
    durationSeconds,
    durationText: formatDuration(durationSeconds),
    stops,
    segments,
    price: {
      amount: priceAmount,
      currency,
      // API.SH /booking/v1/flights returns total offer price (base_fare + tax + fee) for all requested passengers.
      basis: priceAmount !== null ? "total_all_passengers" : "unknown",
      passengerCount: input.passengers,
      baseFare: asFiniteNumber(raw.base_fare),
      tax: asFiniteNumber(raw.tax),
      fee: asFiniteNumber(raw.fee),
    },
    bookingUrl,
    bookingUrlType,
    verification: priceAmount !== null ? "live_search" : "external_link",
    provider: providerName,
  };
}

export function normalizeFlightResponse(params: {
  payload: unknown;
  input: FlightSearchInput;
  providerName: string;
  requestId: string | null;
  durationMs: number;
}): FlightSearchResponse {
  const { payload, input, providerName, requestId, durationMs } = params;

  const parsed = rawFlightResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new TravelProviderError({
      code: "MALFORMED_RESPONSE",
      statusCode: 502,
      message: "Flight provider returned an unexpected response structure.",
    });
  }

  const data = parsed.data;
  if (data.success === false) {
    throw new TravelProviderError({
      code: "UPSTREAM_ERROR",
      statusCode: 502,
      message: data.error || "Flight provider reported an error.",
    });
  }

  if (!Array.isArray(data.items)) {
    throw new TravelProviderError({
      code: "MALFORMED_RESPONSE",
      statusCode: 502,
      message: "Flight provider response is missing the items list.",
    });
  }

  const searchUrl = asString(data.url);
  const warnings: string[] = [];
  const limitations: string[] = [
    "API.SH /booking/v1/flights returns a search-level Booking.com URL rather than guaranteed per-offer direct checkout links.",
    "Item prices represent total offer prices (base fare + taxes + fees) for all searched passengers.",
  ];

  const options = data.items.map((item, idx) =>
    normalizeFlightItem(item, idx, input, searchUrl, providerName)
  );

  const missingPrices = options.filter((o) => o.price.amount === null).length;
  if (missingPrices > 0) {
    warnings.push(`${missingPrices} flight offer(s) did not include a live price.`);
  }

  const externalLinks: ExternalLink[] = [];
  if (searchUrl) {
    externalLinks.push({
      title: `Booking.com flights (${input.origin} → ${input.destination})`,
      provider: "Booking.com",
      url: searchUrl,
      linkType: "search_results",
      verification: "external_link",
    });
  }

  if (Array.isArray(data.baggage_policies)) {
    for (const policy of data.baggage_policies) {
      const name = asString(policy.name);
      const url = asString(policy.url);
      if (name && url) {
        externalLinks.push({
          title: `${name} baggage policy`,
          provider: name,
          url,
          linkType: "baggage_policy",
          verification: "external_link",
        });
      }
    }
  }

  const agg = data.aggregation ?? null;
  const minPricePerAdult = agg ? parseMoneyUnits(agg.minPricePerAdult) : null;

  const total = asNonNegativeNumber(data.total);
  const offset = asNonNegativeNumber(data.offset) ?? input.offset;
  const count = asNonNegativeNumber(data.count) ?? options.length;
  const nextOffset = asNonNegativeNumber(data.next_offset);

  const resolvedChildren = Array.isArray(data.children)
    ? data.children
        .map((c) => Number(c))
        .filter((n) => Number.isInteger(n) && n >= 0)
    : [];

  return flightSearchResponseSchema.parse({
    success: true,
    status: options.length > 0 ? "ok" : "empty",
    verification: options.length > 0 ? "live_search" : "unavailable",
    query: input,
    resolvedRoute: {
      from: asString(data.from),
      to: asString(data.to),
      depart: asString(data.depart),
      returnDate: asString(data.return),
      adults: asNonNegativeNumber(data.adults),
      childrenAges: resolvedChildren,
      cabin: asString(data.cabin),
      sort: asString(data.sort),
    },
    options,
    externalLinks,
    aggregationSummary: {
      totalCount: agg ? asNonNegativeNumber(agg.totalCount) : null,
      filteredTotalCount: agg ? asNonNegativeNumber(agg.filteredTotalCount) : null,
      minDurationHours: agg ? asNonNegativeNumber(agg.durationMin) : null,
      maxDurationHours: agg ? asNonNegativeNumber(agg.durationMax) : null,
      minPricePerAdult: minPricePerAdult
        ? {
            amount: minPricePerAdult.amount,
            currency: minPricePerAdult.currency,
            basis: "per_passenger",
          }
        : null,
    },
    pagination: {
      total: total !== null ? Math.trunc(total) : null,
      offset: Math.trunc(offset),
      count: Math.trunc(count),
      nextOffset: nextOffset !== null ? Math.trunc(nextOffset) : null,
      hasMore: nextOffset !== null,
    },
    warnings,
    limitations,
    meta: {
      provider: providerName,
      endpoint: APISH_FLIGHTS_ENDPOINT,
      cached: typeof data.cached === "boolean" ? data.cached : null,
      fetchedAt: asString(data.fetched_at),
      creditsUsed: asNonNegativeNumber(data.credits_used),
      requestId,
      durationMs,
    },
  });
}

export function buildEmptyFlightResponse(params: {
  input: FlightSearchInput;
  providerName: string;
  warning: string;
  requestId?: string | null;
  durationMs?: number;
}): FlightSearchResponse {
  return flightSearchResponseSchema.parse({
    success: true,
    status: "empty",
    verification: "unavailable",
    query: params.input,
    resolvedRoute: {
      from: null,
      to: null,
      depart: params.input.departureDate,
      returnDate: params.input.returnDate ?? null,
      adults: params.input.passengers - (params.input.childrenAges?.length ?? 0),
      childrenAges: params.input.childrenAges ?? [],
      cabin: params.input.cabinClass,
      sort: params.input.sort,
    },
    options: [],
    externalLinks: [],
    aggregationSummary: {
      totalCount: 0,
      filteredTotalCount: 0,
      minDurationHours: null,
      maxDurationHours: null,
      minPricePerAdult: null,
    },
    pagination: {
      total: 0,
      offset: params.input.offset,
      count: 0,
      nextOffset: null,
      hasMore: false,
    },
    warnings: [params.warning],
    limitations: [
      "API.SH /booking/v1/flights returns a search-level Booking.com URL rather than guaranteed per-offer direct checkout links.",
      "Item prices represent total offer prices (base fare + taxes + fees) for all searched passengers.",
    ],
    meta: {
      provider: params.providerName,
      endpoint: APISH_FLIGHTS_ENDPOINT,
      cached: null,
      fetchedAt: null,
      creditsUsed: null,
      requestId: params.requestId ?? null,
      durationMs: params.durationMs ?? 0,
    },
  });
}
