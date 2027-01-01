import type {
  FlightOption,
  HotelOption,
  TripTravelSelections,
} from "@/types/travel";
import type { Trip } from "@/types/trip";

export type TravelStyle = "Budget" | "Comfortable" | "Luxury";

export interface TravelBudgetAllocation {
  totalBudget: number;
  nights: number;
  hasReturnFlight: boolean;
  style: TravelStyle;
  flightShare: number;
  hotelShare: number;
  flightsTotal: number;
  outboundFlightMax: number;
  returnFlightMax: number;
  hotelTotal: number;
  hotelPerNightMax: number;
  foodAndActivitiesTotal: number;
}

/**
 * Splits a total trip budget (INR) into target allocations for flights,
 * accommodation, and remaining trip expenses.
 */
export function allocateTravelBudget(params: {
  budget: number;
  nights: number;
  hasReturnFlight?: boolean;
  style?: TravelStyle;
}): TravelBudgetAllocation {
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
    flightShare = hasReturnFlight ? 0.5 : 0.3;
    hotelShare = hasReturnFlight ? 0.28 : 0.38;
  }

  const flightsTotal = Math.round(totalBudget * flightShare);
  const outboundFlightMax = hasReturnFlight
    ? Math.round(flightsTotal * 0.5)
    : flightsTotal;
  const returnFlightMax = hasReturnFlight
    ? Math.max(0, flightsTotal - outboundFlightMax)
    : 0;
  const hotelTotal = nights > 0 ? Math.round(totalBudget * hotelShare) : 0;
  const hotelPerNightMax =
    nights > 0 ? Math.round(hotelTotal / nights) : 0;
  const foodAndActivitiesTotal = Math.max(
    0,
    totalBudget - flightsTotal - hotelTotal
  );

  return {
    totalBudget,
    nights,
    hasReturnFlight,
    style,
    flightShare,
    hotelShare,
    flightsTotal,
    outboundFlightMax,
    returnFlightMax,
    hotelTotal,
    hotelPerNightMax,
    foodAndActivitiesTotal,
  };
}

export interface BudgetSufficiencyResult {
  status: "insufficient" | "tight" | "sufficient";
  isInternational: boolean;
  recommendedMinBudget: number;
  budgetStyleMinBudget: number;
  shortfall: number;
  breakdown: {
    transport: number;
    accommodation: number;
    foodAndActivities: number;
  };
  headline: string;
  detail: string;
}

const INTERNATIONAL_DESTINATION_RE =
  /\b(dubai|uae|abu dhabi|paris|france|london|uk|united kingdom|singapore|thailand|bangkok|phuket|krabi|bali|indonesia|japan|tokyo|kyoto|osaka|maldives|mauritius|switzerland|zurich|geneva|italy|rome|milan|venice|spain|barcelona|madrid|usa|united states|new york|los angeles|europe|vietnam|hanoi|malaysia|kuala lumpur|sri lanka|colombo|nepal|kathmandu|bhutan|australia|sydney|melbourne|canada|toronto|turkey|istanbul|egypt|cairo|hong kong|seoul|south korea)\b/i;

function computeStyleBaseline(params: {
  sameCity: boolean;
  isInternational: boolean;
  nights: number;
  days: number;
  travellers: number;
  style: TravelStyle;
}) {
  const rooms = Math.max(1, Math.ceil(params.travellers / 2));
  const hasReturnFlight = params.nights > 0;

  const rates =
    params.style === "Budget"
      ? {
          transportPerPerson: params.sameCity
            ? 400
            : params.isInternational
              ? 24000
              : 2500,
          stayPerRoomNight: params.isInternational ? 3500 : 1400,
          foodLocalPerPersonDay: params.isInternational ? 2200 : 900,
        }
      : params.style === "Luxury"
        ? {
            transportPerPerson: params.sameCity
              ? 1800
              : params.isInternational
                ? 65000
                : hasReturnFlight
                  ? 22000
                  : 12000,
            stayPerRoomNight: params.isInternational ? 14000 : 6000,
            foodLocalPerPersonDay: params.isInternational ? 7000 : 3200,
          }
        : {
            transportPerPerson: params.sameCity
              ? 800
              : params.isInternational
                ? 40000
                : hasReturnFlight
                  ? 17500
                  : 9000,
            stayPerRoomNight: params.isInternational ? 6500 : 2600,
            foodLocalPerPersonDay: params.isInternational ? 3500 : 1500,
          };

  const transport = Math.round(rates.transportPerPerson * params.travellers);
  const accommodation =
    params.nights > 0
      ? Math.round(rates.stayPerRoomNight * rooms * params.nights)
      : 0;
  const foodAndActivities = Math.round(
    rates.foodLocalPerPersonDay * params.travellers * Math.max(1, params.days)
  );
  const rawTotal = transport + accommodation + foodAndActivities;

  // Ensure recommended total guarantees allocated flight & hotel shares cover the baseline.
  const shareRef = allocateTravelBudget({
    budget: 100000,
    nights: params.nights,
    hasReturnFlight,
    style: params.style,
  });
  const minForFlights =
    shareRef.flightShare > 0 ? Math.ceil(transport / shareRef.flightShare) : 0;
  const minForHotels =
    shareRef.hotelShare > 0
      ? Math.ceil(accommodation / shareRef.hotelShare)
      : 0;

  const total = Math.ceil(Math.max(rawTotal, minForFlights, minForHotels) / 500) * 500;

  return {
    total,
    transport,
    accommodation,
    foodAndActivities,
  };
}

/**
 * Evaluates upfront on the starting page whether the entered budget is realistic
 * for the chosen route, duration, traveller count, and travel style.
 */
export function assessStartingBudget(params: {
  origin: string;
  destination: string;
  nights: number;
  days: number;
  travellers: number;
  budget: number;
  style: TravelStyle;
}): BudgetSufficiencyResult {
  const safeNights = Math.max(0, Math.trunc(params.nights));
  const safeDays = Math.max(1, Math.trunc(params.days));
  const safeTravellers = Math.max(1, Math.trunc(params.travellers));
  const safeBudget = Math.max(0, Math.round(params.budget || 0));

  const cleanOrigin = params.origin.trim().toLowerCase();
  const cleanDest = params.destination.trim().toLowerCase();
  const sameCity = Boolean(cleanOrigin && cleanDest && cleanOrigin === cleanDest);
  const isInternational = INTERNATIONAL_DESTINATION_RE.test(params.destination);

  const selectedBaseline = computeStyleBaseline({
    sameCity,
    isInternational,
    nights: safeNights,
    days: safeDays,
    travellers: safeTravellers,
    style: params.style,
  });

  const budgetTierBaseline = computeStyleBaseline({
    sameCity,
    isInternational,
    nights: safeNights,
    days: safeDays,
    travellers: safeTravellers,
    style: "Budget",
  });

  const shortfall = Math.max(0, selectedBaseline.total - safeBudget);
  const fmt = (n: number) => "₹" + Math.round(n).toLocaleString("en-IN");

  if (safeBudget < budgetTierBaseline.total) {
    return {
      status: "insufficient",
      isInternational,
      recommendedMinBudget: selectedBaseline.total,
      budgetStyleMinBudget: budgetTierBaseline.total,
      shortfall,
      breakdown: {
        transport: selectedBaseline.transport,
        accommodation: selectedBaseline.accommodation,
        foodAndActivities: selectedBaseline.foodAndActivities,
      },
      headline: "Entered budget is not enough for this trip",
      detail: `For ${safeDays}D/${safeNights}N with ${safeTravellers} traveller${safeTravellers === 1 ? "" : "s"}, even a Budget-tier trip needs ~${fmt(budgetTierBaseline.total)} (and ${params.style} needs ~${fmt(selectedBaseline.total)}). Please increase your budget by at least ${fmt(budgetTierBaseline.total - safeBudget)} or reduce days/travellers.`,
    };
  }

  if (safeBudget < selectedBaseline.total) {
    return {
      status: "tight",
      isInternational,
      recommendedMinBudget: selectedBaseline.total,
      budgetStyleMinBudget: budgetTierBaseline.total,
      shortfall,
      breakdown: {
        transport: selectedBaseline.transport,
        accommodation: selectedBaseline.accommodation,
        foodAndActivities: selectedBaseline.foodAndActivities,
      },
      headline: `Budget is tight for ${params.style} style`,
      detail: `${params.style} travel typically needs ~${fmt(selectedBaseline.total)} (${fmt(shortfall)} more), or you can switch to Budget style (minimum ~${fmt(budgetTierBaseline.total)}).`,
    };
  }

  return {
    status: "sufficient",
    isInternational,
    recommendedMinBudget: selectedBaseline.total,
    budgetStyleMinBudget: budgetTierBaseline.total,
    shortfall: 0,
    breakdown: {
      transport: selectedBaseline.transport,
      accommodation: selectedBaseline.accommodation,
      foodAndActivities: selectedBaseline.foodAndActivities,
    },
    headline: `Budget looks sufficient for ${params.style} travel`,
    detail: `Estimated baseline: ~${fmt(selectedBaseline.transport)} transport, ~${fmt(selectedBaseline.accommodation)} stay, ~${fmt(selectedBaseline.foodAndActivities)} food & activities.`,
  };
}

export interface QuoteCalculation {
  selected: boolean;
  /** Group total in INR, or null when missing / unknown basis / non-INR currency. */
  amountInr: number | null;
  currency: string | null;
  rawAmount: number | null;
  basisLabel: string | null;
  unavailableReason: string | null;
}

export interface ProjectedBudgetResult {
  originalBudget: number;
  originalEstimated: number;
  outboundFlight: QuoteCalculation;
  returnFlight: QuoteCalculation;
  totalFlightQuote: number | null;
  hotel: QuoteCalculation;
  hasAnySelection: boolean;
  hasPriceAdjustments: boolean;
  replacedTransportation: boolean;
  replacedAccommodation: boolean;
  projectedBreakdown: { name: string; value: number }[];
  projectedTotal: number;
  remaining: number;
  perPerson: number;
  withinBudget: boolean;
  usedPercent: number;
  unavailableReasons: string[];
}

export function getFlightQuoteCost(
  flight: FlightOption | null | undefined
): QuoteCalculation {
  if (!flight) {
    return {
      selected: false,
      amountInr: null,
      currency: null,
      rawAmount: null,
      basisLabel: null,
      unavailableReason: null,
    };
  }

  const { amount, currency, basis, passengerCount } = flight.price;
  const basisLabel =
    basis === "total_all_passengers"
      ? `Total for ${passengerCount} passenger(s)`
      : basis === "per_passenger"
        ? `Per passenger (× ${passengerCount})`
        : "Unknown price basis";

  if (amount === null) {
    return {
      selected: true,
      amountInr: null,
      currency,
      rawAmount: null,
      basisLabel,
      unavailableReason: "Selected flight has no live price quote.",
    };
  }

  if (currency && currency.toUpperCase() !== "INR") {
    return {
      selected: true,
      amountInr: null,
      currency,
      rawAmount: amount,
      basisLabel,
      unavailableReason: `Flight price is in ${currency}; INR conversion is unavailable.`,
    };
  }

  if (basis === "unknown") {
    return {
      selected: true,
      amountInr: null,
      currency: currency ?? "INR",
      rawAmount: amount,
      basisLabel,
      unavailableReason: "Flight price basis is unknown; excluded from projected total.",
    };
  }

  const groupTotal =
    basis === "per_passenger"
      ? Math.round(amount * passengerCount)
      : Math.round(amount);

  return {
    selected: true,
    amountInr: groupTotal,
    currency: currency ?? "INR",
    rawAmount: amount,
    basisLabel,
    unavailableReason: null,
  };
}

export function getHotelQuoteCost(
  hotel: HotelOption | null | undefined,
  nights: number
): QuoteCalculation {
  if (!hotel) {
    return {
      selected: false,
      amountInr: null,
      currency: null,
      rawAmount: null,
      basisLabel: null,
      unavailableReason: null,
    };
  }

  const { amount, currency, basis } = hotel.price;
  const basisLabel =
    basis === "per_night"
      ? `Per night (× ${nights} night${nights === 1 ? "" : "s"})`
      : basis === "total_stay"
        ? `Total stay (${nights} night${nights === 1 ? "" : "s"})`
        : "Unknown price basis";

  if (amount === null) {
    return {
      selected: true,
      amountInr: null,
      currency,
      rawAmount: null,
      basisLabel,
      unavailableReason: "Selected hotel listing has no price quote.",
    };
  }

  if (currency && currency.toUpperCase() !== "INR") {
    return {
      selected: true,
      amountInr: null,
      currency,
      rawAmount: amount,
      basisLabel,
      unavailableReason: `Hotel price is in ${currency}; INR conversion is unavailable.`,
    };
  }

  if (basis === "unknown") {
    return {
      selected: true,
      amountInr: null,
      currency: currency ?? "INR",
      rawAmount: amount,
      basisLabel,
      unavailableReason: "Hotel price basis is unknown; excluded from projected total.",
    };
  }

  const stayTotal =
    basis === "per_night"
      ? Math.round(amount * nights)
      : Math.round(amount);

  return {
    selected: true,
    amountInr: stayTotal,
    currency: currency ?? "INR",
    rawAmount: amount,
    basisLabel,
    unavailableReason: null,
  };
}

/**
 * Integrates selected flight & hotel quotes into the existing AI budget breakdown
 * WITHOUT double counting:
 * - Reliable flight quote(s) replace the AI "Transportation" estimate.
 * - Reliable hotel quote replaces the AI "Accommodation" estimate.
 * - All other categories (Food, Activities, Shopping, Miscellaneous) are preserved.
 * - Non-INR or unknown-basis quotes are flagged and never silently converted.
 */
export function calculateProjectedBudget(
  trip: Trip,
  selections?: TripTravelSelections | null
): ProjectedBudgetResult {
  const selectedOutbound =
    selections?.outbound.options.find(
      (f) => f.id === selections.selectedOutboundId
    ) ?? null;
  const selectedReturn =
    selections?.returnFlight.options.find(
      (f) => f.id === selections.selectedReturnId
    ) ?? null;
  const selectedHotel =
    selections?.hotels.options.find(
      (h) => h.id === selections.selectedHotelId
    ) ?? null;

  const nights = selections?.hotels.nights ?? Math.max(1, trip.nights);

  const outboundFlight = getFlightQuoteCost(selectedOutbound);
  const returnFlight = getFlightQuoteCost(selectedReturn);
  const hotel = getHotelQuoteCost(selectedHotel, nights);

  const flightAmounts = [outboundFlight.amountInr, returnFlight.amountInr].filter(
    (v): v is number => v !== null
  );
  const totalFlightQuote =
    flightAmounts.length > 0
      ? flightAmounts.reduce((sum, v) => sum + v, 0)
      : null;

  const replacedTransportation = totalFlightQuote !== null;
  const replacedAccommodation = hotel.amountInr !== null;

  const projectedBreakdown = trip.budgetBreakdown.map((item) => {
    const key = item.name.trim().toLowerCase();
    if (replacedTransportation && key === "transportation") {
      return { name: item.name, value: totalFlightQuote };
    }
    if (replacedAccommodation && key === "accommodation") {
      return { name: item.name, value: hotel.amountInr as number };
    }
    return { ...item };
  });

  // If the AI breakdown somehow lacked those keys, append them cleanly.
  if (
    replacedTransportation &&
    !projectedBreakdown.some((b) => b.name.trim().toLowerCase() === "transportation")
  ) {
    projectedBreakdown.push({ name: "Transportation", value: totalFlightQuote });
  }
  if (
    replacedAccommodation &&
    !projectedBreakdown.some((b) => b.name.trim().toLowerCase() === "accommodation")
  ) {
    projectedBreakdown.push({ name: "Accommodation", value: hotel.amountInr as number });
  }

  const hasAnySelection =
    outboundFlight.selected || returnFlight.selected || hotel.selected;
  const hasPriceAdjustments = replacedTransportation || replacedAccommodation;

  const projectedTotal = hasPriceAdjustments
    ? projectedBreakdown.reduce((sum, item) => sum + item.value, 0)
    : trip.estimated;

  const remaining = trip.budget - projectedTotal;
  const perPerson =
    trip.travellers > 0 ? Math.round(projectedTotal / trip.travellers) : 0;
  const usedPercent =
    trip.budget > 0 ? Math.round((projectedTotal / trip.budget) * 100) : 0;

  const unavailableReasons = [
    outboundFlight.unavailableReason,
    returnFlight.unavailableReason,
    hotel.unavailableReason,
  ].filter((r): r is string => Boolean(r));

  return {
    originalBudget: trip.budget,
    originalEstimated: trip.estimated,
    outboundFlight,
    returnFlight,
    totalFlightQuote,
    hotel,
    hasAnySelection,
    hasPriceAdjustments,
    replacedTransportation,
    replacedAccommodation,
    projectedBreakdown,
    projectedTotal,
    remaining,
    perPerson,
    withinBudget: remaining >= 0,
    usedPercent,
    unavailableReasons,
  };
}
