import type { infer as ZodInfer } from "zod/mini";
import * as z from "zod/mini";
import { apiRequestSchema, apiSuccessResponseSchema } from "./api-schema";
import { tieredEntrySchema } from "./tier-list-schema";

const labelSchema = z.string().check(z.minLength(1), z.regex(/\S/));
const photoUrlSchema = z.nullable(z.string());

export const createTieredEntryRequestSchema = z.extend(apiRequestSchema, {
  body: z.strictObject({
    label: labelSchema,
    photoUrl: z.optional(photoUrlSchema),
  }),
});
export type CreateTieredEntryRequest = ZodInfer<typeof createTieredEntryRequestSchema>;

export const createTieredEntryResponseSchema = z.extend(apiSuccessResponseSchema, {
  tieredEntry: tieredEntrySchema,
});
export type CreateTieredEntryResponse = ZodInfer<typeof createTieredEntryResponseSchema>;

export const updateTieredEntryRequestSchema = z.extend(apiRequestSchema, {
  params: z.object({ id: z.uuid() }),
  body: z.strictObject({
    label: z.optional(labelSchema),
    photoUrl: z.optional(photoUrlSchema),
  }),
});
export type UpdateTieredEntryRequest = ZodInfer<typeof updateTieredEntryRequestSchema>;

export const updateTieredEntryResponseSchema = createTieredEntryResponseSchema;
export type UpdateTieredEntryResponse = ZodInfer<typeof updateTieredEntryResponseSchema>;

export const searchTieredEntriesRequestSchema = z.extend(apiRequestSchema, {
  query: z.object({
    gameId: z.uuid(),
    q: z.string().check(z.minLength(1), z.regex(/\S/)),
    limit: z.optional(z.string().check(z.regex(/^(?:[1-9]\d?|100)$/))),
    offset: z.optional(z.string().check(z.regex(/^(?:0|[1-9]\d{0,8})$/))),
  }),
});
export type SearchTieredEntriesRequest = ZodInfer<typeof searchTieredEntriesRequestSchema>;

export const searchTieredEntriesResponseSchema = z.extend(apiSuccessResponseSchema, {
  entries: z.array(tieredEntrySchema),
});
export type SearchTieredEntriesResponse = ZodInfer<typeof searchTieredEntriesResponseSchema>;
