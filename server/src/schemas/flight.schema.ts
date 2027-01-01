import { z } from "zod";
import {
  apiShMetadataSchema,
  externalLinkSchema,
  paginationSchema,
  resultStatusSchema,
} from "./travel-common.schema.js";

/**
 * Supported cabin classes matching API.SH GET /booking/v1/flights.
 */
export const flightCabinSchema = z.enum([
  "ECONOMY",
  "PREMIUM_ECONOMY",
  "BUSINESS",
  "FIRST",
]);

export const flightSortSchema = z.enum(["BEST", "CHEAPEST", "FASTEST"]);

/**
 * Incoming API contract for POST /api/flights/search.
 * Accepts either `adults` or `passengers` cleanly; never silently ignores childrenAges.
 */
export const flightSearchInputSchema = z
  .object({
    origin: z.string().trim().min(2, "Origin is required").max(120),
    destination: z.string().trim().min(2, "Destination is required").max(120),
    departureDate: z.iso.date(),
    returnDate: z.iso.date().optional(),
    passengers: z.number().int().min(1).max(9).default(1),
    childrenAges: z.array(z.number().int().min(0).max(17)).max(8).optional(),
    cabinClass: flightCabinSchema.default("ECONOMY"),
    sort: flightSortSchema.default("BEST"),
    maxStops: z.number().int().min(0).max(2).optional(),
    airlines: z
      .array(
        z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z0-9]{2}$/, "Airline code must be a 2-character IATA code")
      )
      .max(10)
      .optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code")
      .default("INR"),
    offset: z.number().int().min(0).default(0),
    maxBudget: z.number().positive().optional(),
  })
  .refine(
    (data) => !data.returnDate || data.returnDate >= data.departureDate,
    {
      message: "Return date must be on or after departure date",
      path: ["returnDate"],
    }
  )
  .refine(
    (data) => !data.childrenAges || data.childrenAges.length < data.passengers,
    {
      message: "At least 1 adult passenger is required (childrenAges length must be less than passengers)",
      path: ["childrenAges"],
    }
  );

export const flightLegSchema = z.object({
  flightNumber: z.string().nullable(),
  carrierCode: z.string().nullable(),
  carrierName: z.string().nullable(),
  operatingCarrierCode: z.string().nullable(),
  operatingCarrierName: z.string().nullable(),
  cabin: z.string().nullable(),
  fromCode: z.string().nullable(),
  toCode: z.string().nullable(),
  departure: z.string().nullable(),
  arrival: z.string().nullable(),
  durationSeconds: z.number().nonnegative().nullable(),
});

export const flightSegmentSchema = z.object({
  fromCode: z.string().nullable(),
  fromName: z.string().nullable(),
  fromCity: z.string().nullable(),
  toCode: z.string().nullable(),
  toName: z.string().nullable(),
  toCity: z.string().nullable(),
  departure: z.string().nullable(),
  arrival: z.string().nullable(),
  durationSeconds: z.number().nonnegative().nullable(),
  durationText: z.string().nullable(),
  stops: z.number().int().nonnegative().nullable(),
  airlines: z.array(z.string()),
  legs: z.array(flightLegSchema),
  cabinLuggage: z.array(z.record(z.string(), z.unknown())),
  checkedLuggage: z.array(z.record(z.string(), z.unknown())),
});

export const flightPriceSchema = z.object({
  amount: z.number().nonnegative().nullable(),
  currency: z.string().nullable(),
  /**
   * API.SH Booking.com flights returns total offer price (base_fare + tax + fee)
   * covering the requested passenger group.
   */
  basis: z.enum(["total_all_passengers", "per_passenger", "unknown"]),
  passengerCount: z.number().int().positive(),
  baseFare: z.number().nullable(),
  tax: z.number().nullable(),
  fee: z.number().nullable(),
});

export const flightOptionSchema = z.object({
  id: z.string(),
  token: z.string().nullable(),
  tripType: z.string().nullable(),
  brandedFare: z.string().nullable(),
  airline: z.string().nullable(),
  departureTime: z.string().nullable(),
  arrivalTime: z.string().nullable(),
  departureAirport: z.string().nullable(),
  arrivalAirport: z.string().nullable(),
  durationSeconds: z.number().nonnegative().nullable(),
  durationText: z.string().nullable(),
  stops: z.number().int().nonnegative().nullable(),
  segments: z.array(flightSegmentSchema),
  price: flightPriceSchema,
  /**
   * Booking.com /flights returns a search-level `url` rather than guaranteed
   * per-offer direct booking URLs. Always keep this distinct.
   */
  bookingUrl: z.string().nullable(),
  bookingUrlType: z.enum(["direct_offer", "search_results", "none"]),
  verification: z.enum(["live_search", "external_link", "unavailable"]),
  provider: z.string(),
});

export const flightSearchResponseSchema = z.object({
  success: z.literal(true),
  status: resultStatusSchema,
  verification: z.enum(["live_search", "unavailable"]),
  query: flightSearchInputSchema,
  resolvedRoute: z.object({
    from: z.string().nullable(),
    to: z.string().nullable(),
    depart: z.string().nullable(),
    returnDate: z.string().nullable(),
    adults: z.number().int().nonnegative().nullable(),
    childrenAges: z.array(z.number().int().nonnegative()),
    cabin: z.string().nullable(),
    sort: z.string().nullable(),
  }),
  options: z.array(flightOptionSchema),
  externalLinks: z.array(externalLinkSchema),
  aggregationSummary: z.object({
    totalCount: z.number().int().nonnegative().nullable(),
    filteredTotalCount: z.number().int().nonnegative().nullable(),
    minDurationHours: z.number().nonnegative().nullable(),
    maxDurationHours: z.number().nonnegative().nullable(),
    minPricePerAdult: z
      .object({
        amount: z.number().nonnegative(),
        currency: z.string(),
        basis: z.literal("per_passenger"),
      })
      .nullable(),
  }),
  pagination: paginationSchema,
  warnings: z.array(z.string()),
  limitations: z.array(z.string()),
  meta: apiShMetadataSchema,
});

export type FlightSearchInput = z.infer<typeof flightSearchInputSchema>;
export type FlightOption = z.infer<typeof flightOptionSchema>;
export type FlightSegment = z.infer<typeof flightSegmentSchema>;
export type FlightLeg = z.infer<typeof flightLegSchema>;
export type FlightSearchResponse = z.infer<typeof flightSearchResponseSchema>;
