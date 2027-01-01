import { z } from "zod";
import { flightOptionSchema } from "./flight.schema.js";
import { hotelOptionSchema } from "./hotel.schema.js";
import { transportAlternativeSchema } from "../services/flights/flight-alternatives.service.js";

/**
 * Persisted flight & hotel search options and user selections stored inside
 * existing `Trip.itinerary` JSON — zero Prisma migration required.
 */
export const searchStatusStateSchema = z.enum([
  "idle",
  "pending",
  "running",
  "completed",
  "empty",
  "incomplete",
  "failed",
]);

export const flightDirectionSnapshotSchema = z.object({
  status: searchStatusStateSchema,
  options: z.array(flightOptionSchema).max(4),
  alternatives: z.array(transportAlternativeSchema).max(4).optional().default([]),
  error: z.string().nullable().default(null),
  warnings: z.array(z.string()).default([]),
  retrievedAt: z.string().nullable().default(null),
});

export const hotelSearchSnapshotSchema = z.object({
  status: searchStatusStateSchema,
  options: z.array(hotelOptionSchema).max(4),
  nights: z.number().int().positive().nullable().default(null),
  error: z.string().nullable().default(null),
  warnings: z.array(z.string()).default([]),
  retrievedAt: z.string().nullable().default(null),
});

export const tripTravelSelectionsSchema = z.object({
  outbound: flightDirectionSnapshotSchema,
  returnFlight: flightDirectionSnapshotSchema,
  hotels: hotelSearchSnapshotSchema,
  selectedOutboundId: z.string().nullable().default(null),
  selectedReturnId: z.string().nullable().default(null),
  selectedHotelId: z.string().nullable().default(null),
});

export type SearchStatusState = z.infer<typeof searchStatusStateSchema>;
export type FlightDirectionSnapshot = z.infer<typeof flightDirectionSnapshotSchema>;
export type HotelSearchSnapshot = z.infer<typeof hotelSearchSnapshotSchema>;
export type TripTravelSelections = z.infer<typeof tripTravelSelectionsSchema>;
