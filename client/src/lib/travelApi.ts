import axios from "axios";
import api from "./axios";
import type {
  FlightDirectionSnapshot,
  FlightSearchPayload,
  FlightSearchResponse,
  HotelSearchPayload,
  HotelSearchResponse,
  HotelSearchSnapshot,
  TripTravelSelections,
} from "@/types/travel";
import type { Trip } from "@/types/trip";

const MAX_DISPLAY_OPTIONS = 2;

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.message || fallback;
  }
  return fallback;
}

export async function searchFlights(
  payload: FlightSearchPayload,
  signal?: AbortSignal
): Promise<FlightSearchResponse> {
  const { data } = await api.post<FlightSearchResponse>(
    "/api/flights/search",
    payload,
    { signal }
  );
  return data;
}

export async function searchHotels(
  payload: HotelSearchPayload,
  signal?: AbortSignal
): Promise<HotelSearchResponse> {
  const { data } = await api.post<HotelSearchResponse>(
    "/api/hotels/search",
    payload,
    { signal }
  );
  return data;
}

export async function saveTripTravelSelections(
  tripId: string,
  selections: TripTravelSelections
): Promise<Trip> {
  const { data } = await api.patch<{
    success: boolean;
    trip: Trip;
  }>(`/api/trips/${tripId}/travel-selections`, selections);
  return data.trip;
}

/**
 * Runs two independent one-way flight searches (outbound + optional return)
 * and one hotel search concurrently, returning normalized top-2 snapshots.
 * Provider failures never throw — they are captured cleanly per snapshot.
 */
export async function searchAllTravelOptions(params: {
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  travellers: number;
}): Promise<TripTravelSelections> {
  const hasReturnDate = params.endDate > params.startDate;
  const hasValidHotelDates = params.endDate > params.startDate;

  const [outboundResult, returnResult, hotelResult] = await Promise.allSettled([
    searchFlights({
      origin: params.origin.trim(),
      destination: params.destination.trim(),
      departureDate: params.startDate,
      passengers: params.travellers,
      cabinClass: "ECONOMY",
      sort: "BEST",
      currency: "INR",
    }),
    hasReturnDate
      ? searchFlights({
          origin: params.destination.trim(),
          destination: params.origin.trim(),
          departureDate: params.endDate,
          passengers: params.travellers,
          cabinClass: "ECONOMY",
          sort: "BEST",
          currency: "INR",
        })
      : Promise.resolve(null),
    hasValidHotelDates
      ? searchHotels({
          destination: params.destination.trim(),
          checkInDate: params.startDate,
          checkOutDate: params.endDate,
          guests: params.travellers,
          rooms: 1,
          currency: "INR",
          sort: "best",
          priceType: "night",
          limit: 10,
        })
      : Promise.resolve(null),
  ]);

  const mapFlightSnapshot = (
    result: PromiseSettledResult<FlightSearchResponse | null>,
    label: string
  ): FlightDirectionSnapshot => {
    if (result.status === "rejected") {
      return {
        status: "failed",
        options: [],
        error: getErrorMessage(result.reason, `Could not load ${label} flights.`),
        warnings: [],
        retrievedAt: new Date().toISOString(),
      };
    }
    if (result.value === null) {
      return {
        status: "idle",
        options: [],
        error: null,
        warnings: [],
        retrievedAt: null,
      };
    }
    const topOptions = result.value.options.slice(0, MAX_DISPLAY_OPTIONS);
    return {
      status: topOptions.length > 0 ? "completed" : "empty",
      options: topOptions,
      error: null,
      warnings: result.value.warnings,
      retrievedAt: result.value.meta.fetchedAt ?? new Date().toISOString(),
    };
  };

  const mapHotelSnapshot = (
    result: PromiseSettledResult<HotelSearchResponse | null>
  ): HotelSearchSnapshot => {
    if (result.status === "rejected") {
      return {
        status: "failed",
        options: [],
        nights: null,
        error: getErrorMessage(result.reason, "Could not load hotel listings."),
        warnings: [],
        retrievedAt: new Date().toISOString(),
      };
    }
    if (result.value === null) {
      return {
        status: "idle",
        options: [],
        nights: null,
        error: "Hotel search requires at least 1 night (check-out after check-in).",
        warnings: [],
        retrievedAt: null,
      };
    }
    const topHotels = result.value.hotels.slice(0, MAX_DISPLAY_OPTIONS);
    return {
      status: topHotels.length > 0 ? "completed" : "empty",
      options: topHotels,
      nights: result.value.nights,
      error: null,
      warnings: result.value.warnings,
      retrievedAt: result.value.meta.fetchedAt ?? new Date().toISOString(),
    };
  };

  return {
    outbound: mapFlightSnapshot(outboundResult, "outbound"),
    returnFlight: mapFlightSnapshot(returnResult, "return"),
    hotels: mapHotelSnapshot(hotelResult),
    selectedOutboundId: null,
    selectedReturnId: null,
    selectedHotelId: null,
  };
}
