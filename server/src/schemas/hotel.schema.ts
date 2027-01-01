import { z } from "zod";
import {
  apiShMetadataSchema,
  externalLinkSchema,
  paginationSchema,
  resultStatusSchema,
} from "./travel-common.schema.js";

/**
 * Supported sort & price_type values matching API.SH GET /skyscanner/v1/hotels.
 */
export const hotelSortSchema = z.enum(["best", "price", "rating", "stars", "distance"]);
export const hotelPriceTypeSchema = z.enum(["night", "total"]);

/**
 * Incoming API contract for POST /api/hotels/search.
 */
export const hotelSearchInputSchema = z
  .object({
    destination: z.string().trim().min(2, "Destination is required").max(160),
    checkInDate: z.iso.date(),
    checkOutDate: z.iso.date(),
    guests: z.number().int().min(1).max(20).default(2),
    rooms: z.number().int().min(1).max(10).default(1),
    childrenAges: z.array(z.number().int().min(0).max(17)).max(10).optional(),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Currency must be a 3-letter ISO code")
      .default("INR"),
    market: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, "Market must be a 2-letter country code")
      .optional(),
    sort: hotelSortSchema.default("best"),
    priceType: hotelPriceTypeSchema.default("night"),
    limit: z.number().int().min(1).max(60).default(30),
    offset: z.number().int().min(0).default(0),
    maxBudget: z.number().positive().optional(),
  })
  .refine((data) => data.checkOutDate > data.checkInDate, {
    message: "Check-out date must be after check-in date",
    path: ["checkOutDate"],
  })
  .refine(
    (data) => !data.childrenAges || data.childrenAges.length < data.guests,
    {
      message: "At least 1 adult guest is required (childrenAges length must be less than guests)",
      path: ["childrenAges"],
    }
  );

export const hotelOfferSchema = z.object({
  site: z.string(),
  price: z.number().nonnegative().nullable(),
  currency: z.string().nullable(),
  url: z.string().nullable(),
  verification: z.enum(["live_search", "external_link"]),
});

export const hotelPriceSchema = z.object({
  amount: z.number().nonnegative().nullable(),
  priceBeforeDiscount: z.number().nonnegative().nullable(),
  priceWithTaxes: z.number().nonnegative().nullable(),
  discountPercent: z.number().nonnegative().nullable(),
  currency: z.string().nullable(),
  basis: z.enum(["per_night", "total_stay", "unknown"]),
});

export const hotelOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  stars: z.number().int().min(0).max(5).nullable(),
  location: z.object({
    area: z.string().nullable(),
    place: z.string().nullable(),
  }),
  coordinates: z.object({
    lat: z.number().min(-90).max(90).nullable(),
    lng: z.number().min(-180).max(180).nullable(),
    source: z.enum(["provider"]).nullable(),
  }),
  rating: z.object({
    score: z.number().nonnegative().nullable(),
    label: z.string().nullable(),
    reviewCount: z.number().int().nonnegative().nullable(),
    scale: z.number().positive().nullable(),
  }),
  /**
   * API.SH Skyscanner /hotels returns property-level search listings and
   * indicative cheapest pricing/partner deeplinks — NOT verified room-level
   * inventory (room names, bed counts, cancellation policies).
   */
  availability: z.object({
    roomInventoryVerified: z.boolean(),
    status: z.enum(["verified_available", "unverified_listing", "unavailable"]),
    rooms: z.array(
      z.object({
        name: z.string(),
        capacity: z.number().int().positive().nullable(),
        refundable: z.boolean().nullable(),
        price: hotelPriceSchema,
      })
    ),
    note: z.string(),
  }),
  price: hotelPriceSchema,
  images: z.array(z.string()),
  bookingUrl: z.string().nullable(),
  offers: z.array(hotelOfferSchema),
  verification: z.enum(["unverified_listing", "live_search", "unavailable"]),
  provider: z.string(),
});

export const hotelSearchResponseSchema = z.object({
  success: z.literal(true),
  status: resultStatusSchema,
  verification: z.enum(["unverified_listing", "live_search", "unavailable"]),
  query: hotelSearchInputSchema,
  nights: z.number().int().positive(),
  resolvedSearch: z.object({
    entityId: z.string().nullable(),
    place: z.string().nullable(),
    checkInDate: z.string().nullable(),
    checkOutDate: z.string().nullable(),
    adults: z.number().int().nonnegative().nullable(),
    rooms: z.number().int().nonnegative().nullable(),
    childrenAges: z.array(z.number().int().nonnegative()),
    market: z.string().nullable(),
    currency: z.string().nullable(),
    sort: z.string().nullable(),
    complete: z.boolean().nullable(),
    medianPrice: z.number().nonnegative().nullable(),
  }),
  hotels: z.array(hotelOptionSchema),
  externalLinks: z.array(externalLinkSchema),
  pagination: paginationSchema,
  warnings: z.array(z.string()),
  limitations: z.array(z.string()),
  meta: apiShMetadataSchema,
});

export type HotelSearchInput = z.infer<typeof hotelSearchInputSchema>;
export type HotelOption = z.infer<typeof hotelOptionSchema>;
export type HotelSearchResponse = z.infer<typeof hotelSearchResponseSchema>;
