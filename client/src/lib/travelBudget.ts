import type {
  FlightOption,
  HotelOption,
  TripTravelSelections,
} from "@/types/travel";
import type { Trip } from "@/types/trip";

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
