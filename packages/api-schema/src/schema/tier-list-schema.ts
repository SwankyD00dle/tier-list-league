import type { infer as ZodInfer } from "zod/mini";
import * as z from "zod/mini";
import { apiRequestSchema, apiSuccessResponseSchema } from "./api-schema";

export const tierListEntrySchema = z.object({
  SS: z.array(z.string()),
  S: z.array(z.string()),
  A: z.array(z.string()),
  B: z.array(z.string()),
  C: z.array(z.string()),
  D: z.array(z.string()),
  E: z.array(z.string()),
  F: z.array(z.string()),
});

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
