import type { infer as ZodInfer } from "zod/mini";
import * as z from "zod/mini";
import { apiRequestSchema, apiSuccessResponseSchema } from "./api-schema";

import { tierInputSchema, tierListSchema } from "./tier-list-schema";

export const submitTierListRequestSchema = z.extend(apiRequestSchema, {
  params: z.object({
    roundId: z.uuid(),
  }),
  body: z.object({
    userId: z.uuid(),
    entries: z.array(tierInputSchema),
  }),
});

export type SubmitTierListRequest = ZodInfer<typeof submitTierListRequestSchema>;

export const submitTierListResponseSchema = z.extend(apiSuccessResponseSchema, {
  tierList: tierListSchema,
  role: z.union([z.literal("host"), z.literal("participant")]),
});

export type SubmitTierListResponse = ZodInfer<typeof submitTierListResponseSchema>;
