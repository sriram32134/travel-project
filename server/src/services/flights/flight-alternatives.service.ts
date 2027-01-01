import { z } from "zod";
import { llm } from "../../config/llm.js";

export const transportAlternativeInputSchema = z.object({
  origin: z.string().trim().min(2).max(120),
  destination: z.string().trim().min(2).max(120),
  departureDate: z.iso.date(),
  returnDate: z.iso.date().optional(),
  passengers: z.number().int().min(1).max(20).default(1),
  maxBudget: z.number().positive().optional(),
  reason: z.string().optional(),
});

export const transportAlternativeSchema = z.object({
  id: z.string(),
  mode: z.enum(["train", "bus", "cab", "ferry", "connecting_hub"]),
  title: z.string(),
  route: z.string(),
  estimatedTotalCostInr: z.number().nonnegative(),
  durationText: z.string(),
  notes: z.string(),
  withinBudget: z.boolean(),
});

const alternativesLlmOutputSchema = z.object({
  alternatives: z
    .array(
      z.object({
        mode: z.enum(["train", "bus", "cab", "ferry", "connecting_hub"]),
        title: z.string(),
        route: z.string(),
        estimatedTotalCostInr: z.number().nonnegative(),
        durationText: z.string(),
        notes: z.string(),
      })
    )
    .min(1)
    .max(4),
});

export type TransportAlternativeInput = z.infer<
  typeof transportAlternativeInputSchema
>;
export type TransportAlternative = z.infer<typeof transportAlternativeSchema>;

/**
 * Generates realistic AI-suggested alternative transport options (rail, bus, cab,
 * ferry, or nearest-hub connection) when direct/connecting flights are unavailable.
 */
export async function suggestAlternativeTransport(
  input: TransportAlternativeInput
): Promise<TransportAlternative[]> {
  const budgetNote = input.maxBudget
    ? `Target total group budget cap: ₹${Math.round(input.maxBudget)} INR.`
    : "Prefer affordable realistic options in INR.";

  const response = await llm
    .withStructuredOutput(alternativesLlmOutputSchema)
    .invoke([
      {
        role: "system",
        content: `
          You are a travel transport advisor for TrippAI.
          Live flights were unavailable for the requested route (${input.reason || "no direct flight route"}).
          Suggest 2-3 realistic alternative transport options (e.g., train, overnight bus, cab/self-drive, ferry, or nearest airport + rail/cab connection).
          Rules:
          - Order options strictly from lowest to highest estimatedTotalCostInr.
          - estimatedTotalCostInr must be the realistic total cost in INR for ALL ${input.passengers} passenger(s) for this leg.
          - ${budgetNote}
          - Be concise and factual (real train/bus corridors where known, realistic travel durations).
        `,
      },
      {
        role: "user",
        content: JSON.stringify(input),
      },
    ]);

  return response.alternatives
    .map((item, idx) => ({
      id: `alt_${item.mode}_${idx}`,
      mode: item.mode,
      title: item.title.trim(),
      route: item.route.trim(),
      estimatedTotalCostInr: Math.round(item.estimatedTotalCostInr),
      durationText: item.durationText.trim(),
      notes: item.notes.trim(),
      withinBudget:
        input.maxBudget !== undefined
          ? item.estimatedTotalCostInr <= input.maxBudget
          : true,
    }))
    .sort((a, b) => a.estimatedTotalCostInr - b.estimatedTotalCostInr);
}
