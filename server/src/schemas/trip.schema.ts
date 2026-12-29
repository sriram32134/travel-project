import { z } from "zod";

export const tripInputSchema = z.object({
  origin: z.string().trim().min(1),
  destination: z.string().trim().min(1),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
  travellers: z.number().int().min(1),
  budget: z.number().positive(),
  style: z.enum(["Budget", "Comfortable", "Luxury"]),
  interests: z.array(z.string()),
  notes: z.string().optional(),
}).refine(
  (data) => data.endDate >= data.startDate,
  {
    message: "End date must be on or after start date",
    path: ["endDate"],
  }
);

export type TripInput = z.infer<typeof tripInputSchema>;