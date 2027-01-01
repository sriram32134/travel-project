import type { TripTravelSelections } from "./travel";

export interface Activity {
  time: string;
  placeName: string;
  description: string;
  imageUrl: string;
  duration: string;
  estimatedCost: number;
  lat: number | null;
  lng: number | null;
}

export interface DayPlan {
  day: number;
  date: string;
  title: string;
  transport: string;
  estimatedCost: number;
  activities: Activity[];
}

export type ItineraryVariantId = "budget" | "balanced" | "relaxed";

export interface ItineraryVariant {
  id: ItineraryVariantId;
  label: string;
  tagline: string;
  estimated: number;
  budgetBreakdown: {
    name: string;
    value: number;
  }[];
  itinerary: DayPlan[];
}

export interface WeatherDayForecast {
  date: string;
  condition: string;
  severity: "clear" | "cloudy" | "rain" | "storm";
  weatherCode: number;
  tempMinC: number | null;
  tempMaxC: number | null;
  precipitationProb: number | null;
  precipitationMm: number | null;
  windMaxKmh: number | null;
  isForecasted: boolean;
}

export interface TripWeatherReport {
  destination: string;
  resolvedLocation: string;
  latitude: number | null;
  longitude: number | null;
  current: {
    temperatureC: number | null;
    condition: string;
    windKmh: number | null;
    precipitationMm: number | null;
    observedAt: string | null;
  };
  days: WeatherDayForecast[];
  hasWeatherDisruption: boolean;
  disruptedDates: string[];
  note: string | null;
}

export interface RescheduleInfo {
  rescheduledAt: string;
  reason: string;
  flightDelayHours?: number;
  weatherDisruptedDates?: string[];
}

export interface Trip {
  id: string;
  title: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  days: number;
  nights: number;
  travellers: number;
  budget: number;
  style?: "Budget" | "Comfortable" | "Luxury";
  estimated: number;
  createdAt: string;
  coverImage: string;
  summary: string;

  highlights: string[];
  attractions: string[];
  stays: string[];
  food: string[];
  transport: string[];
  tips: string[];

  sources: {
    title: string;
    url: string;
  }[];

  budgetBreakdown: {
    name: string;
    value: number;
  }[];

  itinerary: DayPlan[];
  variants?: ItineraryVariant[];
  activeVariantId?: ItineraryVariantId;
  rescheduleInfo?: RescheduleInfo;
  travelSelections?: TripTravelSelections;
}

export interface TravelPackage {
  id: string;
  title: string;
  description: string;
  coverImage: string;
  origin: string;
  destination: string;
  days: number;
  nights: number;
  minTravellers: number;
  maxTravellers: number;
  price: number;
  pricingType: "PER_PERSON" | "FIXED_GROUP";
  inclusions: string[];
  exclusions: string[];
  contactName: string;
  contactPhone: string;
  isActive: boolean;
}