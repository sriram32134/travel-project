import { llm } from "../config/llm.js";
import { allocateTripBudget, type TravelStyle } from "../lib/budget-allocator.js";
import { itinerarySchema, itineraryResultSchema } from "../schemas/itinerary.schema.js";
import { budgetAgent } from "./budget.agent.js";
import { imageAgent } from "./image.agent.js";
import { mapAgent } from "./map.agent.js";
import {
  getTripWeatherReport,
  type TripWeatherReport,
} from "../services/weather/weather.service.js";
import type {
  RescheduleRequestInput,
  TripInput,
} from "../schemas/trip.schema.js";
import type { ResearchData } from "../schemas/research.schema.js";
import type { MapData } from "../schemas/map.schema.js";

export interface RescheduleResult {
  estimated: number;
  budgetBreakdown: MapData["budgetBreakdown"];
  itinerary: MapData["itinerary"];
  weather: TripWeatherReport;
  rescheduleInfo: {
    rescheduledAt: string;
    reason: string;
    flightDelayHours: number;
    weatherDisruptedDates: string[];
  };
}

/**
 * Automatically reschedules the full multi-day itinerary across ALL dates when
 * a flight delay or real-time weather interruption occurs, preserving the trip's
 * original budget ceiling and updating real images & coordinates.
 */
export async function rescheduleTripItinerary(params: {
  tripInput: TripInput;
  research: ResearchData;
  currentItinerary: MapData["itinerary"];
  request: RescheduleRequestInput;
}): Promise<RescheduleResult> {
  const { tripInput, research, currentItinerary, request } = params;

  const start = new Date(tripInput.startDate);
  const nights = Math.max(0, currentItinerary.length - 1);
  const days = currentItinerary.length;

  // Use first valid coordinate from existing itinerary as geocoding fallback
  const firstPoint = currentItinerary
    .flatMap((d) => d.activities)
    .find((a) => typeof a.lat === "number" && typeof a.lng === "number");

  const weather = await getTripWeatherReport({
    destination: tripInput.destination,
    startDate: tripInput.startDate,
    endDate: tripInput.endDate,
    fallbackCoords:
      firstPoint && firstPoint.lat !== null && firstPoint.lng !== null
        ? { lat: firstPoint.lat, lng: firstPoint.lng }
        : null,
  });

  const budgetAllocation = allocateTripBudget({
    budget: tripInput.budget,
    nights,
    hasReturnFlight: nights > 0,
    style: tripInput.style as TravelStyle,
  });

  const delayHours = request.flightDelayHours ?? 0;
  const affectedWeatherDays = request.weatherInterruption
    ? weather.days.filter((d) => d.severity === "rain" || d.severity === "storm")
    : [];

  const reasonParts: string[] = [];
  if (delayHours > 0) {
    reasonParts.push(`Outbound flight delayed by ${delayHours}h`);
  }
  if (affectedWeatherDays.length > 0) {
    reasonParts.push(
      `Weather alerts (${affectedWeatherDays.map((d) => `${d.date}: ${d.condition}`).join(", ")})`
    );
  }
  if (request.customNote) {
    reasonParts.push(request.customNote);
  }
  if (reasonParts.length === 0) {
    reasonParts.push("Optimized schedule across all trip dates using live weather");
  }

  const { sources: _sources, ...researchData } = research;

  const response = await llm
    .withStructuredOutput(itinerarySchema)
    .invoke([
      {
        role: "system",
        content: `
          You are an intelligent travel disruption & rescheduling planner for TrippAI.
          Regenerate the complete ${days}-day itinerary across ALL dates (${tripInput.startDate} to ${tripInput.endDate}) to handle disruptions while strictly preserving the same group budget of ₹${tripInput.budget} INR.

          DISRUPTION RULES:
          1. FLIGHT DELAY (${delayHours} hours):
             - If delayHours > 0, push Day 1 arrival, airport transit, check-in, and subsequent Day 1 activities forward by ~${delayHours} hours (in 12-hour time format).
             - If Day 1 loses sightseeing slots due to late arrival, redistribute those missed sightseeing places into Days 2..${days} so the traveller still visits key spots!
          2. REAL-TIME WEATHER ADAPTATION ACROSS ALL DATES:
             - Review the daily forecast in weather.days for EVERY date.
             - On rainy, stormy, or high-wind dates, move outdoor activities (beaches, treks, boat rides, outdoor forts, viewpoints) to clearer days across the trip, and schedule indoor or weather-safe alternatives (museums, heritage churches/temples, covered markets, local cafes, indoor workshops/shopping) on affected dates!
             - If the user reported a weather interruption note, adapt the affected dates even if long-range forecast is outside 16 days.
          3. SAME BUDGET CONSTRAINT (STRICT):
             - Total trip cost must stay within ₹${tripInput.budget} INR (flights/transport cap: ₹${budgetAllocation.flightBudgetTotal}, hotel cap: ₹${budgetAllocation.hotelBudgetTotal}, food: ₹${budgetAllocation.foodBudgetTotal}, activities: ₹${budgetAllocation.activitiesAndLocalBudget}).
             - Do NOT add expensive luxury upgrades when rescheduling.
          4. FORMAT:
             - Generate exactly ${days} days matching the full trip duration.
             - Use actual place names in ${tripInput.destination}.
             - Do not generate prices, images, coordinates, dates, or day numbers.
        `,
      },
      {
        role: "user",
        content: JSON.stringify({
          tripInput,
          days,
          nights,
          flightDelayHours: delayHours,
          weatherInterruption: request.weatherInterruption,
          customNote: request.customNote ?? "",
          weather,
          budgetAllocation,
          previousItinerary: currentItinerary.map((d) => ({
            day: d.day,
            date: d.date,
            title: d.title,
            activities: d.activities.map((a) => ({
              time: a.time,
              placeName: a.placeName,
              duration: a.duration,
            })),
          })),
          research: researchData,
        }),
      },
    ]);

  if (response.itinerary.length !== days) {
    throw new Error("Rescheduled itinerary days mismatch");
  }

  const datedItinerary = response.itinerary.map((day, index) => {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + index);
    return {
      ...day,
      day: index + 1,
      date: date.toISOString().slice(0, 10),
    };
  });

  const structuredItinerary = itineraryResultSchema.parse({
    title: response.title,
    days,
    nights,
    itinerary: datedItinerary,
  });

  const budgetData = await budgetAgent(
    tripInput,
    research,
    structuredItinerary
  );
  const imageData = await imageAgent(tripInput, budgetData);
  const mapData = await mapAgent(tripInput, imageData);

  return {
    estimated: mapData.estimated,
    budgetBreakdown: mapData.budgetBreakdown,
    itinerary: mapData.itinerary,
    weather,
    rescheduleInfo: {
      rescheduledAt: new Date().toISOString(),
      reason: reasonParts.join(" · "),
      flightDelayHours: delayHours,
      weatherDisruptedDates: affectedWeatherDays.map((d) => d.date),
    },
  };
}
