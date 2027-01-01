import axios from "axios";
import api from "./axios";
import {
  allocateTravelBudget,
  type TravelStyle,
} from "./travelBudget";
import type {
  FlightDirectionSnapshot,
  FlightOption,
  FlightSearchPayload,
  FlightSearchResponse,
  HotelOption,
  HotelSearchPayload,
  HotelSearchResponse,
  HotelSearchSnapshot,
  TransportAlternative,
  TripTravelSelections,
} from "@/types/travel";
import type {
  ItineraryVariantId,
  Trip,
  TripWeatherReport,
} from "@/types/trip";

const MAX_DISPLAY_OPTIONS = 4;

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    return error.response?.data?.message || fallback;
  }
  return fallback;
}

function sortFlightsLowToHigh(options: FlightOption[]): FlightOption[] {
  return [...options].sort((a, b) => {
    const aPrice = a.price.amount;
    const bPrice = b.price.amount;
    if (aPrice === null && bPrice === null) return 0;
    if (aPrice === null) return 1;
    if (bPrice === null) return -1;
    if (aPrice !== bPrice) return aPrice - bPrice;

    const aStops = a.stops ?? Number.MAX_SAFE_INTEGER;
    const bStops = b.stops ?? Number.MAX_SAFE_INTEGER;
    if (aStops !== bStops) return aStops - bStops;

    const aDuration = a.durationSeconds ?? Number.MAX_SAFE_INTEGER;
    const bDuration = b.durationSeconds ?? Number.MAX_SAFE_INTEGER;
    return aDuration - bDuration;
  });
}

function getHotelStayCost(hotel: HotelOption, nights: number): number | null {
  if (hotel.price.amount === null) return null;
  if (hotel.price.basis === "per_night") {
    return hotel.price.amount * Math.max(1, nights);
  }
  return hotel.price.amount;
}

function sortHotelsLowToHigh(hotels: HotelOption[], nights: number): HotelOption[] {
  return [...hotels].sort((a, b) => {
    const aCost = getHotelStayCost(a, nights);
    const bCost = getHotelStayCost(b, nights);
    if (aCost === null && bCost === null) return 0;
    if (aCost === null) return 1;
    if (bCost === null) return -1;
    if (aCost !== bCost) return aCost - bCost;

    const aRating = a.rating.score ?? 0;
    const bRating = b.rating.score ?? 0;
    if (aRating !== bRating) return bRating - aRating;
    return (b.stars ?? 0) - (a.stars ?? 0);
  });
}

function selectFlightsForBudget(
  options: FlightOption[],
  directionCap?: number,
  totalCap?: number
): { options: FlightOption[]; warning: string | null } {
  const sorted = sortFlightsLowToHigh(options);
  if (sorted.length === 0) return { options: [], warning: null };

  if (directionCap !== undefined && directionCap > 0) {
    const withinDirection = sorted.filter(
      (o) => o.price.amount !== null && o.price.amount <= directionCap
    );
    if (withinDirection.length > 0) {
      return {
        options: withinDirection.slice(0, MAX_DISPLAY_OPTIONS),
        warning: null,
      };
    }

    if (totalCap !== undefined && totalCap > directionCap) {
      const withinTotal = sorted.filter(
        (o) => o.price.amount !== null && o.price.amount <= totalCap
      );
      if (withinTotal.length > 0) {
        return {
          options: withinTotal.slice(0, MAX_DISPLAY_OPTIONS),
          warning: `Flights exceed the single-direction target of ₹${Math.round(directionCap).toLocaleString("en-IN")} but fit within the total flight allocation of ₹${Math.round(totalCap).toLocaleString("en-IN")}.`,
        };
      }
    }

    const effectiveCap = totalCap ?? directionCap;
    return {
      options: sorted.slice(0, MAX_DISPLAY_OPTIONS),
      warning: `No live flights fit within the allocated flight budget of ₹${Math.round(effectiveCap).toLocaleString("en-IN")}; showing lowest-priced available options.`,
    };
  }

  return { options: sorted.slice(0, MAX_DISPLAY_OPTIONS), warning: null };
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

export async function fetchFlightAlternatives(
  payload: {
    origin: string;
    destination: string;
    departureDate: string;
    returnDate?: string;
    passengers: number;
    maxBudget?: number;
    reason?: string;
  },
  signal?: AbortSignal
): Promise<TransportAlternative[]> {
  const { data } = await api.post<{
    success: boolean;
    alternatives: TransportAlternative[];
  }>("/api/flights/alternatives", payload, { signal });
  return data.alternatives ?? [];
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

export async function switchTripVariantApi(
  tripId: string,
  variantId: ItineraryVariantId
): Promise<Trip> {
  const { data } = await api.patch<{
    success: boolean;
    trip: Trip;
  }>(`/api/trips/${tripId}/variant`, { variantId });
  return data.trip;
}

export async function getTripWeatherApi(
  tripId: string,
  signal?: AbortSignal
): Promise<TripWeatherReport> {
  const { data } = await api.get<{
    success: boolean;
    weather: TripWeatherReport;
  }>(`/api/trips/${tripId}/weather`, { signal });
  return data.weather;
}

export async function rescheduleTripApi(
  tripId: string,
  payload: {
    flightDelayHours: number;
    weatherInterruption: boolean;
    customNote?: string;
  }
): Promise<{ trip: Trip; weather: TripWeatherReport }> {
  const { data } = await api.post<{
    success: boolean;
    trip: Trip;
    weather: TripWeatherReport;
  }>(`/api/trips/${tripId}/reschedule`, payload);
  return { trip: data.trip, weather: data.weather };
}

/**
 * Runs two independent one-way flight searches (outbound + optional return)
 * and one hotel search concurrently, sorted low-to-high by price and
 * allocated according to the user's trip budget.
 * Provider failures never throw — they are captured cleanly per snapshot.
 */
export async function searchAllTravelOptions(params: {
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  travellers: number;
  budget?: number;
  style?: TravelStyle;
}): Promise<TripTravelSelections> {
  const hasReturnDate = params.endDate > params.startDate;
  const hasValidHotelDates = params.endDate > params.startDate;
  const nights = Math.max(
    0,
    Math.round(
      (Date.parse(`${params.endDate}T00:00:00Z`) -
        Date.parse(`${params.startDate}T00:00:00Z`)) /
        86_400_000
    )
  );

  const allocation =
    params.budget !== undefined && params.budget > 0
      ? allocateTravelBudget({
          budget: params.budget,
          nights,
          hasReturnFlight: hasReturnDate,
          style: params.style,
        })
      : null;

  const [outboundResult, returnResult, hotelResult] = await Promise.allSettled([
    searchFlights({
      origin: params.origin.trim(),
      destination: params.destination.trim(),
      departureDate: params.startDate,
      passengers: params.travellers,
      cabinClass: "ECONOMY",
      sort: "CHEAPEST",
      currency: "INR",
      maxBudget: allocation?.flightsTotal,
    }),
    hasReturnDate
      ? searchFlights({
          origin: params.destination.trim(),
          destination: params.origin.trim(),
          departureDate: params.endDate,
          passengers: params.travellers,
          cabinClass: "ECONOMY",
          sort: "CHEAPEST",
          currency: "INR",
          maxBudget: allocation?.flightsTotal,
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
          sort: "price",
          priceType: "night",
          limit: 30,
          maxBudget:
            allocation && allocation.hotelTotal > 0
              ? allocation.hotelTotal
              : undefined,
        })
      : Promise.resolve(null),
  ]);

  const mapFlightSnapshot = (
    result: PromiseSettledResult<FlightSearchResponse | null>,
    label: string,
    directionCap?: number,
    totalCap?: number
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

    const picked = selectFlightsForBudget(
      result.value.options,
      directionCap,
      totalCap
    );
    const warnings = picked.warning
      ? Array.from(new Set([...result.value.warnings, picked.warning]))
      : result.value.warnings;

    return {
      status: picked.options.length > 0 ? "completed" : "empty",
      options: picked.options,
      error: null,
      warnings,
      retrievedAt: result.value.meta.fetchedAt ?? new Date().toISOString(),
    };
  };

  const outboundSnapshot = mapFlightSnapshot(
    outboundResult,
    "outbound",
    allocation?.outboundFlightMax,
    allocation?.flightsTotal
  );

  // Use remaining flight allocation after cheapest outbound option for return flights
  const cheapestOutboundAmount =
    outboundSnapshot.options[0]?.price.amount ?? null;
  const returnDirectionCap =
    allocation !== null
      ? cheapestOutboundAmount !== null
        ? Math.max(
            0,
            allocation.flightsTotal - cheapestOutboundAmount
          ) || allocation.returnFlightMax
        : allocation.returnFlightMax
      : undefined;

  const returnSnapshot = mapFlightSnapshot(
    returnResult,
    "return",
    returnDirectionCap,
    allocation?.flightsTotal
  );

  // If live flights (direct or connecting) are unavailable for a valid future leg,
  // automatically fetch AI-suggested alternative transport options within the allocated budget.
  const todayStr = new Date().toISOString().slice(0, 10);
  const canSuggestAlternatives = params.startDate >= todayStr;

  const [outboundAlts, returnAlts] = await Promise.all([
    canSuggestAlternatives && outboundSnapshot.options.length === 0
      ? fetchFlightAlternatives({
          origin: params.origin.trim(),
          destination: params.destination.trim(),
          departureDate: params.startDate,
          passengers: params.travellers,
          maxBudget: allocation?.outboundFlightMax,
          reason: outboundSnapshot.error || "No live flights available",
        }).catch(() => [])
      : Promise.resolve([]),
    canSuggestAlternatives &&
    hasReturnDate &&
    returnSnapshot.options.length === 0
      ? fetchFlightAlternatives({
          origin: params.destination.trim(),
          destination: params.origin.trim(),
          departureDate: params.endDate,
          passengers: params.travellers,
          maxBudget: allocation?.returnFlightMax,
          reason: returnSnapshot.error || "No live return flights available",
        }).catch(() => [])
      : Promise.resolve([]),
  ]);

  outboundSnapshot.alternatives = outboundAlts;
  returnSnapshot.alternatives = returnAlts;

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

    const responseNights = result.value.nights;
    const sortedHotels = sortHotelsLowToHigh(result.value.hotels, responseNights);
    const hotelCap = allocation?.hotelTotal;

    let selectedHotels = sortedHotels;
    let extraWarning: string | null = null;

    if (hotelCap !== undefined && hotelCap > 0 && sortedHotels.length > 0) {
      const withinBudget = sortedHotels.filter((hotel) => {
        const stayCost = getHotelStayCost(hotel, responseNights);
        return stayCost !== null && stayCost <= hotelCap;
      });
      if (withinBudget.length > 0) {
        selectedHotels = withinBudget;
      } else {
        extraWarning = `No hotels fit within the allocated stay budget of ₹${Math.round(hotelCap).toLocaleString("en-IN")}; showing lowest-priced available options.`;
      }
    }

    const topHotels = selectedHotels.slice(0, MAX_DISPLAY_OPTIONS);
    const warnings = extraWarning
      ? Array.from(new Set([...result.value.warnings, extraWarning]))
      : result.value.warnings;

    return {
      status: topHotels.length > 0 ? "completed" : "empty",
      options: topHotels,
      nights: responseNights,
      error: null,
      warnings,
      retrievedAt: result.value.meta.fetchedAt ?? new Date().toISOString(),
    };
  };

  return {
    outbound: outboundSnapshot,
    returnFlight: returnSnapshot,
    hotels: mapHotelSnapshot(hotelResult),
    selectedOutboundId: null,
    selectedReturnId: null,
    selectedHotelId: null,
  };
}
