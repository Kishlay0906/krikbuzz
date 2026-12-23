import { z } from "zod";

export const predictionSchema = z.strictObject({
  innings: z.literal([1, 2]),
  over: z.int32().positive(),
  bucket: z.enum(["0-5", "6-10", "11+"])
});

export type PredictionInput = z.infer<typeof predictionSchema>;