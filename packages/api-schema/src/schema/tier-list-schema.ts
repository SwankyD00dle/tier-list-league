import type { infer as ZodInfer } from "zod/mini";
import * as z from "zod/mini";
import { apiRequestSchema, apiSuccessResponseSchema } from "./api-schema";

export const tierInputSchema = z.object({
  label: z.string(),
  data: z.array(z.string()),
});

export const tierSchema = z.extend(tierInputSchema, {
  id: z.uuid(),
  colorHex: z.optional(z.string()),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.nullable(z.iso.datetime()),
});

export const tierListSchema = z.object({
  id: z.uuid(),
  createdBy: z.nullable(z.uuid()),
  entries: z.array(tierSchema),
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
