import type { FlightOption } from "../schemas/flight.schema.js";
import type { HotelOption } from "../schemas/hotel.schema.js";

export type TravelStyle = "Budget" | "Comfortable" | "Luxury";

export interface TripBudgetAllocation {
  totalBudget: number;
  nights: number;
  hasReturnFlight: boolean;
  style: TravelStyle;
  flightShare: number;
  hotelShare: number;
  flightBudgetTotal: number;
  outboundFlightBudget: number;
  returnFlightBudget: number;
  hotelBudgetTotal: number;
  hotelPerNightBudget: number;
  foodBudgetTotal: number;
  activitiesAndLocalBudget: number;
}

/**
 * Allocates a total trip budget (INR) across flights/intercity transport,
 * accommodation, food, and activities/local transport based on trip length and style.
 */
export function allocateTripBudget(params: {
  budget: number;
  nights: number;
  hasReturnFlight?: boolean;
  style?: TravelStyle;
}): TripBudgetAllocation {
  const totalBudget = Math.max(0, Math.round(params.budget));
  const nights = Math.max(0, Math.trunc(params.nights));
  const hasReturnFlight = params.hasReturnFlight ?? nights > 0;
  const style: TravelStyle = params.style ?? "Comfortable";

  let flightShare: number;
  let hotelShare: number;

  if (nights === 0) {
    flightShare = hasReturnFlight ? 0.5 : 0.35;
    hotelShare = 0;
  } else if (style === "Budget") {
    flightShare = hasReturnFlight ? 0.35 : 0.22;
    hotelShare = hasReturnFlight ? 0.3 : 0.35;
  } else if (style === "Luxury") {
    flightShare = hasReturnFlight ? 0.48 : 0.3;
    hotelShare = hasReturnFlight ? 0.32 : 0.42;
  } else {
    // Comfortable
    flightShare = hasReturnFlight ? 0.5 : 0.3;
    hotelShare = hasReturnFlight ? 0.28 : 0.38;
  }

  const flightBudgetTotal = Math.round(totalBudget * flightShare);
  const outboundFlightBudget = hasReturnFlight
    ? Math.round(flightBudgetTotal * 0.5)
    : flightBudgetTotal;
  const returnFlightBudget = hasReturnFlight
    ? Math.max(0, flightBudgetTotal - outboundFlightBudget)
    : 0;

  const hotelBudgetTotal = nights > 0 ? Math.round(totalBudget * hotelShare) : 0;
  const hotelPerNightBudget =
    nights > 0 ? Math.round(hotelBudgetTotal / nights) : 0;

  const remaining = Math.max(0, totalBudget - flightBudgetTotal - hotelBudgetTotal);
  const foodBudgetTotal = Math.round(remaining * 0.55);
  const activitiesAndLocalBudget = Math.max(0, remaining - foodBudgetTotal);

  return {
    totalBudget,
    nights,
    hasReturnFlight,
    style,
    flightShare,
    hotelShare,
    flightBudgetTotal,
    outboundFlightBudget,
    returnFlightBudget,
    hotelBudgetTotal,
    hotelPerNightBudget,
    foodBudgetTotal,
    activitiesAndLocalBudget,
  };
}

/**
 * Sorts flight options strictly from lowest to highest price.
 * Options with missing prices are placed after priced options.
 */
export function sortFlightsLowToHigh(options: FlightOption[]): FlightOption[] {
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

/**
 * Filters sorted flight options to those within `maxBudget`.
 * If none fit `maxBudget`, falls back to the cheapest options with a warning.
 */
export function applyFlightBudgetAllocation(
  options: FlightOption[],
  maxBudget?: number
): { options: FlightOption[]; warning: string | null } {
  const sorted = sortFlightsLowToHigh(options);
  if (maxBudget === undefined || !Number.isFinite(maxBudget) || maxBudget <= 0) {
    return { options: sorted, warning: null };
  }

  const withinBudget = sorted.filter(
    (opt) => opt.price.amount !== null && opt.price.amount <= maxBudget
  );

  if (withinBudget.length > 0) {
    return { options: withinBudget, warning: null };
  }

  if (sorted.length === 0) {
    return { options: sorted, warning: null };
  }

  return {
    options: sorted,
    warning: `No live flights fit within the allocated flight budget of ₹${Math.round(maxBudget).toLocaleString("en-IN")}; showing lowest-priced available options.`,
  };
}

/**
 * Returns the effective total stay cost for a hotel option over `nights`.
 */
export function getHotelEffectiveStayCost(
  hotel: HotelOption,
  nights: number
): number | null {
  if (hotel.price.amount === null) return null;
  if (hotel.price.basis === "per_night") {
    return hotel.price.amount * Math.max(1, nights);
  }
  return hotel.price.amount;
}

/**
 * Sorts hotel options strictly from lowest to highest stay cost.
 * Options with missing prices are placed after priced options.
 */
export function sortHotelsLowToHigh(
  hotels: HotelOption[],
  nights: number
): HotelOption[] {
  return [...hotels].sort((a, b) => {
    const aCost = getHotelEffectiveStayCost(a, nights);
    const bCost = getHotelEffectiveStayCost(b, nights);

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

/**
 * Filters sorted hotel options to those within `maxBudget` total stay cost.
 * If none fit `maxBudget`, falls back to the lowest-priced options with a warning.
 */
export function applyHotelBudgetAllocation(
  hotels: HotelOption[],
  nights: number,
  maxBudget?: number
): { hotels: HotelOption[]; warning: string | null } {
  const sorted = sortHotelsLowToHigh(hotels, nights);
  if (maxBudget === undefined || !Number.isFinite(maxBudget) || maxBudget <= 0) {
    return { hotels: sorted, warning: null };
  }

  const withinBudget = sorted.filter((hotel) => {
    const stayCost = getHotelEffectiveStayCost(hotel, nights);
    return stayCost !== null && stayCost <= maxBudget;
  });

  if (withinBudget.length > 0) {
    return { hotels: withinBudget, warning: null };
  }

  if (sorted.length === 0) {
    return { hotels: sorted, warning: null };
  }

  return {
    hotels: sorted,
    warning: `No hotels fit within the allocated stay budget of ₹${Math.round(maxBudget).toLocaleString("en-IN")}; showing lowest-priced available options.`,
  };
}
