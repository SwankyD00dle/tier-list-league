import type { infer as ZodInfer } from "zod/mini";
import * as z from "zod/mini";
import { apiRequestSchema, apiSuccessResponseSchema } from "./api-schema";

export const tierListEntrySchema = z.record(z.string(), z.array(z.string()));

export const tierListSchema = z.object({
  id: z.uuid(),
  createdBy: z.nullable(z.uuid()),
  data: tierListEntrySchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const getTierListRequestSchema = z.extend(apiRequestSchema, {
  params: z.object({
    id: z.uuid(),
  }),
});

export type GetTierListRequest = ZodInfer<typeof getTierListRequestSchema>;

export const getTierListResponseSchema = z.extend(apiSuccessResponseSchema, {
  tierList: tierListSchema,
});

export type GetTierListResponse = ZodInfer<typeof getTierListResponseSchema>;
