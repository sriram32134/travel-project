export type SearchStatusState =
  | "idle"
  | "pending"
  | "running"
  | "completed"
  | "empty"
  | "failed";

export interface FlightLeg {
  flightNumber: string | null;
  carrierCode: string | null;
  carrierName: string | null;
  operatingCarrierCode: string | null;
  operatingCarrierName: string | null;
  cabin: string | null;
  fromCode: string | null;
  toCode: string | null;
  departure: string | null;
  arrival: string | null;
  durationSeconds: number | null;
}

export interface FlightSegment {
  fromCode: string | null;
  fromName: string | null;
  fromCity: string | null;
  toCode: string | null;
  toName: string | null;
  toCity: string | null;
  departure: string | null;
  arrival: string | null;
  durationSeconds: number | null;
  durationText: string | null;
  stops: number | null;
  airlines: string[];
  legs: FlightLeg[];
  cabinLuggage: Record<string, unknown>[];
  checkedLuggage: Record<string, unknown>[];
}

export interface FlightPrice {
  amount: number | null;
  currency: string | null;
  basis: "total_all_passengers" | "per_passenger" | "unknown";
  passengerCount: number;
  baseFare: number | null;
  tax: number | null;
  fee: number | null;
}

export interface FlightOption {
  id: string;
  token: string | null;
  tripType: string | null;
  brandedFare: string | null;
  airline: string | null;
  departureTime: string | null;
  arrivalTime: string | null;
  departureAirport: string | null;
  arrivalAirport: string | null;
  durationSeconds: number | null;
  durationText: string | null;
  stops: number | null;
  segments: FlightSegment[];
  price: FlightPrice;
  bookingUrl: string | null;
  bookingUrlType: "direct_offer" | "search_results" | "none";
  verification: "live_search" | "external_link" | "unavailable";
  provider: string;
}

export interface FlightSearchPayload {
  origin: string;
  destination: string;
  departureDate: string;
  returnDate?: string;
  passengers: number;
  cabinClass?: "ECONOMY" | "PREMIUM_ECONOMY" | "BUSINESS" | "FIRST";
  sort?: "BEST" | "CHEAPEST" | "FASTEST";
  currency?: string;
  offset?: number;
  maxBudget?: number;
}

export interface FlightSearchResponse {
  success: true;
  status: "ok" | "empty" | "unavailable";
  verification: "live_search" | "unavailable";
  options: FlightOption[];
  warnings: string[];
  limitations: string[];
  meta: {
    provider: string;
    endpoint: string;
    cached: boolean | null;
    fetchedAt: string | null;
    creditsUsed: number | null;
    requestId: string | null;
    durationMs: number;
  };
}

export interface HotelOffer {
  site: string;
  price: number | null;
  currency: string | null;
  url: string | null;
  verification: "live_search" | "external_link";
}

export interface HotelPrice {
  amount: number | null;
  priceBeforeDiscount: number | null;
  priceWithTaxes: number | null;
  discountPercent: number | null;
  currency: string | null;
  basis: "per_night" | "total_stay" | "unknown";
}

export interface HotelOption {
  id: string;
  name: string;
  stars: number | null;
  location: {
    area: string | null;
    place: string | null;
  };
  coordinates: {
    lat: number | null;
    lng: number | null;
    source: "provider" | null;
  };
  rating: {
    score: number | null;
    label: string | null;
    reviewCount: number | null;
    scale: number | null;
  };
  availability: {
    roomInventoryVerified: boolean;
    status: "verified_available" | "unverified_listing" | "unavailable";
    rooms: {
      name: string;
      capacity: number | null;
      refundable: boolean | null;
      price: HotelPrice;
    }[];
    note: string;
  };
  price: HotelPrice;
  images: string[];
  bookingUrl: string | null;
  offers: HotelOffer[];
  verification: "unverified_listing" | "live_search" | "unavailable";
  provider: string;
}

export interface HotelSearchPayload {
  destination: string;
  checkInDate: string;
  checkOutDate: string;
  guests: number;
  rooms?: number;
  currency?: string;
  market?: string;
  sort?: "best" | "price" | "rating" | "stars" | "distance";
  priceType?: "night" | "total";
  limit?: number;
  offset?: number;
  maxBudget?: number;
}

export interface HotelSearchResponse {
  success: true;
  status: "ok" | "empty" | "unavailable";
  verification: "unverified_listing" | "live_search" | "unavailable";
  nights: number;
  hotels: HotelOption[];
  warnings: string[];
  limitations: string[];
  meta: {
    provider: string;
    endpoint: string;
    cached: boolean | null;
    fetchedAt: string | null;
    creditsUsed: number | null;
    requestId: string | null;
    durationMs: number;
  };
}

export interface TransportAlternative {
  id: string;
  mode: "train" | "bus" | "cab" | "ferry" | "connecting_hub";
  title: string;
  route: string;
  estimatedTotalCostInr: number;
  durationText: string;
  notes: string;
  withinBudget: boolean;
}

export interface FlightDirectionSnapshot {
  status: SearchStatusState;
  options: FlightOption[];
  alternatives?: TransportAlternative[];
  error: string | null;
  warnings: string[];
  retrievedAt: string | null;
}

export interface HotelSearchSnapshot {
  status: SearchStatusState;
  options: HotelOption[];
  nights: number | null;
  error: string | null;
  warnings: string[];
  retrievedAt: string | null;
}

export interface TripTravelSelections {
  outbound: FlightDirectionSnapshot;
  returnFlight: FlightDirectionSnapshot;
  hotels: HotelSearchSnapshot;
  selectedOutboundId: string | null;
  selectedReturnId: string | null;
  selectedHotelId: string | null;
}

export function createEmptyTravelSelections(): TripTravelSelections {
  return {
    outbound: {
      status: "idle",
      options: [],
      alternatives: [],
      error: null,
      warnings: [],
      retrievedAt: null,
    },
    returnFlight: {
      status: "idle",
      options: [],
      alternatives: [],
      error: null,
      warnings: [],
      retrievedAt: null,
    },
    hotels: {
      status: "idle",
      options: [],
      nights: null,
      error: null,
      warnings: [],
      retrievedAt: null,
    },
    selectedOutboundId: null,
    selectedReturnId: null,
    selectedHotelId: null,
  };
}
