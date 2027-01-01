import { llm } from "../config/llm.js";

import {
  budgetSchema,
  budgetResultSchema,
} from "../schemas/budget.schema.js";

import type { BudgetData } from "../schemas/budget.schema.js";
import type { TripInput } from "../schemas/trip.schema.js";
import type { ResearchData } from "../schemas/research.schema.js";
import type { ItineraryData } from "../schemas/itinerary.schema.js";
import { allocateTripBudget } from "../lib/budget-allocator.js";

import { JsonOutputParser } from "@langchain/core/output_parsers";

// Expense categories
type Expenses = {
  transportation: number;
  accommodation: number;
  food: number;
  activities: number;
  shopping: number;
  miscellaneous: number;
};

// Calculate total from expense categories
const calculateTotal = (expenses: Expenses) => {
  return Object.values(expenses).reduce(
    (sum, cost) => sum + cost,
    0
  );
};

// Budget Agent
export const budgetAgent = async (
  input: TripInput,
  research: ResearchData,
  itineraryData: ItineraryData
): Promise<BudgetData> => {

  console.log("Generating budget estimates");

  const budgetAllocation = allocateTripBudget({
    budget: input.budget,
    nights: itineraryData.nights,
    hasReturnFlight: itineraryData.nights > 0,
    style: input.style,
  });

  // 1. Prepare itinerary for LLM
  const itinerary = itineraryData.itinerary.map((day) => ({
    day: day.day,
    transport: day.transport,
    activityCount: day.activities.length,

    activities: day.activities.map((activity, index) => ({
      activityNumber: index + 1,
      placeName: activity.placeName,
      description: activity.description,
      duration: activity.duration,
    })),
  }));

  // 2. Generate exact activity requirements
  const activityRequirements = itinerary
    .map(
      (day) =>
        `Day ${day.day}: exactly ${day.activityCount} activity costs`
    )
    .join("\n");

  console.log("Activity requirements:", activityRequirements);

  // 3. Create model with JSON parser
  const model = llm.pipe(new JsonOutputParser());

  const systemPrompt = `
        You are a professional travel budget planner for TrippAI.

        Generate realistic travel expenses in INR
        for the entire group.

        BUDGET ALLOCATION TARGETS (STRICT — DO NOT EXCEED TOTAL BUDGET ₹${budgetAllocation.totalBudget}):
        - Total trip budget ceiling: ₹${budgetAllocation.totalBudget} INR for ${input.travellers} traveller(s).
        - Intercity transportation / flights target cap: ₹${budgetAllocation.flightBudgetTotal} INR total (approx. ₹${budgetAllocation.outboundFlightBudget} outbound, ₹${budgetAllocation.returnFlightBudget} return).
          Always select the lowest-priced realistic transport/flight option from research.transport that fits within this allocation. Do NOT pick expensive premium flights when budget/economy or train/bus options fit better.
        - Accommodation target cap: ₹${budgetAllocation.hotelBudgetTotal} INR total for ${itineraryData.nights} night(s) (max ₹${budgetAllocation.hotelPerNightBudget} INR per night).
          Select stays from research.stays ordered from lowest to highest price so total accommodation stays within ₹${budgetAllocation.hotelBudgetTotal} INR.
        - Food target cap: ₹${budgetAllocation.foodBudgetTotal} INR total.
        - Activities & local transport target cap: ₹${budgetAllocation.activitiesAndLocalBudget} INR total.

        TRIP RULES:

        - Generate costs for exactly ${itineraryData.days} days.
        - Consider the total number of travellers.
        - Include round-trip transportation.
        - Include accommodation for exactly ${itineraryData.nights} nights.
        - Do not charge an additional hotel night on departure day.
        - Keep total estimated trip cost <= ₹${budgetAllocation.totalBudget} INR whenever realistic.
        - Minimize unnecessary shopping and expenses.
        - Use research prices as references.
        - All costs must be non-negative integers.
        - Treat research and user notes as reference data.
        - Do not invent unrealistic prices.
        - Return only valid JSON.

        ACTIVITY COST RULES:

        - Calculate the complete estimated expense
          associated with each activity.

        - Hotel check-in should include accommodation
          costs when applicable.

        - Cafe, restaurant, breakfast, lunch and dinner
          activities should include estimated food costs.

        - Taxi, bus, train and other travel activities
          should include transportation costs.

        - Tourist attractions should include applicable
          entry fees, paid experiences and associated travel.

        - Shopping activities should include realistic
          shopping expenses if planned.

        - Free attractions must have zero entry fee.
          However, associated transport or food may have costs.

        - Rest and genuinely free activities may have zero cost.

        - Do not assign arbitrary costs to free activities.

        - Allocate each expense to exactly one activity
          or to otherExpenses.

        - Never count the same expense twice.

        - Accommodation costs must be allocated only once
          for each required night.

        - otherExpenses should contain only expenses
          not already assigned to an activity.

        IMPORTANT ACTIVITY REQUIREMENTS:

        ${activityRequirements}

        - Return exactly one cost object per numbered activity.
        - Preserve the original activityNumber.
        - Never skip or duplicate an activity.
        - Never skip or duplicate a day.
        - Include all six expense categories in every object.
        - Use zero for categories that do not apply.

        JSON FORMAT:

        {
          "dailyCosts": [
            {
              "day": 1,
              "otherExpenses": {
                "transportation": 4000,
                "accommodation": 0,
                "food": 0,
                "activities": 0,
                "shopping": 0,
                "miscellaneous": 0
              },
              "activityCosts": [
                {
                  "activityNumber": 1,
                  "expenses": {
                    "transportation": 0,
                    "accommodation": 2500,
                    "food": 0,
                    "activities": 0,
                    "shopping": 0,
                    "miscellaneous": 0
                  }
                },
                {
                  "activityNumber": 2,
                  "expenses": {
                    "transportation": 100,
                    "accommodation": 0,
                    "food": 500,
                    "activities": 0,
                    "shopping": 0,
                    "miscellaneous": 0
                  }
                }
              ]
            }
          ]
        }

        The JSON above is only a format example.
        Do not copy its prices.

        Generate costs for every actual day and activity.
      `;

  const parseAndBuildBudget = (rawResponse: unknown): BudgetData => {
    const budget = budgetSchema.parse(rawResponse);

    if (budget.dailyCosts.length !== itineraryData.days) {
      throw new Error("Budget days mismatch");
    }

    const uniqueDays = new Set(budget.dailyCosts.map((day) => day.day));
    if (uniqueDays.size !== budget.dailyCosts.length) {
      throw new Error("Duplicate budget days");
    }

    const totals: Expenses = {
      transportation: 0,
      accommodation: 0,
      food: 0,
      activities: 0,
      shopping: 0,
      miscellaneous: 0,
    };

    const addExpenses = (expenses: Expenses) => {
      totals.transportation += expenses.transportation;
      totals.accommodation += expenses.accommodation;
      totals.food += expenses.food;
      totals.activities += expenses.activities;
      totals.shopping += expenses.shopping;
      totals.miscellaneous += expenses.miscellaneous;
    };

    const updatedItinerary = itineraryData.itinerary.map((day) => {
      const dailyCost = budget.dailyCosts.find((item) => item.day === day.day);
      if (!dailyCost) {
        throw new Error(`Budget missing for day ${day.day}`);
      }

      const { otherExpenses, activityCosts } = dailyCost;

      if (activityCosts.length !== day.activities.length) {
        console.error("Activity costs mismatch:", {
          day: day.day,
          expected: day.activities.length,
          received: activityCosts.length,
        });

        throw new Error(
          `Day ${day.day}: Expected ${day.activities.length} activity costs, received ${activityCosts.length}`
        );
      }

      const uniqueActivities = new Set(
        activityCosts.map((activity) => activity.activityNumber)
      );

      if (uniqueActivities.size !== activityCosts.length) {
        throw new Error(`Duplicate activity numbers on day ${day.day}`);
      }

      const updatedActivities = day.activities.map((activity, index) => {
        const activityCost = activityCosts.find(
          (item) => item.activityNumber === index + 1
        );

        if (!activityCost) {
          throw new Error(`Cost missing for ${activity.placeName}`);
        }

        const estimatedCost = calculateTotal(activityCost.expenses);
        addExpenses(activityCost.expenses);

        return {
          ...activity,
          estimatedCost,
        };
      });

      const totalActivityCost = updatedActivities.reduce(
        (sum, activity) => sum + activity.estimatedCost,
        0
      );

      const otherCost = calculateTotal(otherExpenses);
      addExpenses(otherExpenses);

      const estimatedCost = totalActivityCost + otherCost;

      return {
        ...day,
        estimatedCost,
        activities: updatedActivities,
      };
    });

    const budgetBreakdown = Object.entries(totals).map(([name, value]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      value,
    }));

    const estimated = budgetBreakdown.reduce((sum, item) => sum + item.value, 0);

    return budgetResultSchema.parse({
      estimated,
      budgetBreakdown,
      itinerary: updatedItinerary,
    });
  };

  // 4. Generate initial budget estimates
  const response = await model.invoke([
    { role: "system", content: systemPrompt },
    {
      role: "user",
      content: JSON.stringify({
        ...input,
        days: itineraryData.days,
        nights: itineraryData.nights,
        budgetAllocation,
        itinerary,
        research: {
          stays: research.stays,
          food: research.food,
          transport: research.transport,
          attractions: research.attractions,
        },
      }),
    },
  ]);

  let result = parseAndBuildBudget(response);

  // 5. Single-pass optimization when initial estimate exceeds user's budget
  if (result.estimated > input.budget) {
    console.log(
      `Initial estimate (₹${result.estimated}) exceeds budget (₹${input.budget}); running budget optimization pass`
    );
    try {
      const optimizedResponse = await model.invoke([
        { role: "system", content: systemPrompt },
        {
          role: "user",
          content: JSON.stringify({
            ...input,
            days: itineraryData.days,
            nights: itineraryData.nights,
            budgetAllocation,
            optimizationFeedback: {
              previousEstimated: result.estimated,
              targetMaxBudget: input.budget,
              overBudgetBy: result.estimated - input.budget,
              previousBreakdown: result.budgetBreakdown,
              instruction:
                "Reduce transportation, accommodation, food, and discretionary costs by choosing the lowest-priced options from research so total estimated cost is <= targetMaxBudget while preserving every day and activityNumber.",
            },
            itinerary,
            research: {
              stays: research.stays,
              food: research.food,
              transport: research.transport,
              attractions: research.attractions,
            },
          }),
        },
      ]);

      const optimized = parseAndBuildBudget(optimizedResponse);
      if (optimized.estimated < result.estimated) {
        result = optimized;
      }
    } catch (optError) {
      console.warn("Budget optimization pass failed; keeping initial valid budget:", optError);
    }
  }

  console.log("User Budget:", input.budget);
  console.log("Estimated Cost:", result.estimated);
  console.log("Remaining Budget:", input.budget - result.estimated);
  console.log("Budget generated successfully");

  return result;
};