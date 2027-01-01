import { llm } from "../config/llm.js";
import { allocateTripBudget } from "../lib/budget-allocator.js";
import { budgetAgent } from "./budget.agent.js";
import { imageAgent } from "./image.agent.js";
import { mapAgent } from "./map.agent.js";
import { itinerarySchema, itineraryResultSchema } from "../schemas/itinerary.schema.js";
import type { TripInput } from "../schemas/trip.schema.js";
import type { ResearchData } from "../schemas/research.schema.js";
import type { MapData } from "../schemas/map.schema.js";

export type VariantId = "budget" | "balanced" | "relaxed";

export interface TripItineraryVariant {
  id: VariantId;
  label: string;
  tagline: string;
  estimated: number;
  budgetBreakdown: { name: string; value: number }[];
  itinerary: MapData["itinerary"];
}

async function buildSingleVariant(params: {
  id: "budget" | "relaxed";
  label: string;
  tagline: string;
  styleInstruction: string;
  targetBudgetMultiplier: number;
  input: TripInput;
  research: ResearchData;
  days: number;
  nights: number;
  start: Date;
}): Promise<TripItineraryVariant> {
  const effectiveInput: TripInput = {
    ...params.input,
    budget: Math.max(
      1000,
      Math.round(params.input.budget * params.targetBudgetMultiplier)
    ),
    style: params.id === "budget" ? "Budget" : params.input.style,
  };

  const budgetAllocation = allocateTripBudget({
    budget: effectiveInput.budget,
    nights: params.nights,
    hasReturnFlight: params.nights > 0,
    style: effectiveInput.style,
  });

  const { sources: _sources, ...researchData } = params.research;

  const rawItinerary = await llm
    .withStructuredOutput(itinerarySchema)
    .invoke([
      {
        role: "system",
        content: `
          You are a travel itinerary planner for TrippAI creating the "${params.label}" itinerary option.
          ${params.styleInstruction}

          Generate exactly ${params.days} days of travel itinerary.
          Target group budget ceiling: ₹${effectiveInput.budget} INR (flights/transport cap: ₹${budgetAllocation.flightBudgetTotal}, hotel cap: ₹${budgetAllocation.hotelBudgetTotal} for ${params.nights} nights).
          Include both well-known highlights and offbeat/minute local gems from research.
          Rules:
          - Include arrival and departure travel.
          - Use 12-hour time format and realistic durations.
          - Do not invent places or generate prices, images, coordinates, dates, or day numbers.
        `,
      },
      {
        role: "user",
        content: JSON.stringify({
          ...effectiveInput,
          days: params.days,
          nights: params.nights,
          budgetAllocation,
          research: researchData,
        }),
      },
    ]);

  if (rawItinerary.itinerary.length !== params.days) {
    throw new Error(`Variant ${params.id} days mismatch`);
  }

  const datedItinerary = rawItinerary.itinerary.map((day, index) => {
    const date = new Date(params.start);
    date.setUTCDate(date.getUTCDate() + index);
    return {
      ...day,
      day: index + 1,
      date: date.toISOString().slice(0, 10),
    };
  });

  const structuredItinerary = itineraryResultSchema.parse({
    title: rawItinerary.title,
    days: params.days,
    nights: params.nights,
    itinerary: datedItinerary,
  });

  const budgetData = await budgetAgent(
    effectiveInput,
    params.research,
    structuredItinerary
  );
  const imageData = await imageAgent(effectiveInput, budgetData);
  const mapData = await mapAgent(effectiveInput, imageData);

  return {
    id: params.id,
    label: params.label,
    tagline: params.tagline,
    estimated: mapData.estimated,
    budgetBreakdown: mapData.budgetBreakdown,
    itinerary: mapData.itinerary,
  };
}

/**
 * Generates 3 distinct itinerary variants for every trip:
 * 1) Budget Saver  2) Balanced Explorer (primary)  3) Relaxed & Scenic
 */
export async function generateItineraryVariants(
  input: TripInput,
  research: ResearchData,
  primaryMapData: MapData
): Promise<TripItineraryVariant[]> {
  const start = new Date(input.startDate);
  const nights = primaryMapData.itinerary.length - 1;
  const days = primaryMapData.itinerary.length;

  const balancedVariant: TripItineraryVariant = {
    id: "balanced",
    label: "Balanced Explorer",
    tagline: "Must-see landmarks, local gems & balanced daily pacing within budget.",
    estimated: primaryMapData.estimated,
    budgetBreakdown: primaryMapData.budgetBreakdown,
    itinerary: primaryMapData.itinerary,
  };

  const [budgetSettled, relaxedSettled] = await Promise.allSettled([
    buildSingleVariant({
      id: "budget",
      label: "Budget Saver",
      tagline: "Maximizes savings with free viewpoints, local transit & street food.",
      styleInstruction:
        "Prioritize free and low-cost attractions, public/shared transit, budget stays, and authentic street food / local eateries to minimize spend.",
      targetBudgetMultiplier: 0.78,
      input,
      research,
      days,
      nights,
      start,
    }),
    buildSingleVariant({
      id: "relaxed",
      label: "Relaxed & Scenic",
      tagline: "Unhurried 2-3 scenic stops/day with cafes, sunsets & leisure time.",
      styleInstruction:
        "Design a relaxed, unhurried pace with 2-3 scenic or cultural stops per day, leisurely cafe/sunset breaks, and minimal rushing between distant zones.",
      targetBudgetMultiplier: 0.96,
      input,
      research,
      days,
      nights,
      start,
    }),
  ]);

  const budgetVariant: TripItineraryVariant =
    budgetSettled.status === "fulfilled"
      ? budgetSettled.value
      : {
          id: "budget",
          label: "Budget Saver",
          tagline: "Cost-trimmed version keeping essential highlights.",
          estimated: Math.round(primaryMapData.estimated * 0.8),
          budgetBreakdown: primaryMapData.budgetBreakdown.map((b) => ({
            name: b.name,
            value: Math.round(b.value * 0.8),
          })),
          itinerary: primaryMapData.itinerary.map((d) => ({
            ...d,
            estimatedCost: Math.round(d.estimatedCost * 0.8),
            activities: d.activities.map((a) => ({
              ...a,
              estimatedCost: Math.round(a.estimatedCost * 0.8),
            })),
          })),
        };

  const relaxedVariant: TripItineraryVariant =
    relaxedSettled.status === "fulfilled"
      ? relaxedSettled.value
      : {
          id: "relaxed",
          label: "Relaxed & Scenic",
          tagline: "Unhurried pace focused on top scenic stops.",
          estimated: primaryMapData.estimated,
          budgetBreakdown: primaryMapData.budgetBreakdown,
          itinerary: primaryMapData.itinerary,
        };

  return [budgetVariant, balancedVariant, relaxedVariant];
}
