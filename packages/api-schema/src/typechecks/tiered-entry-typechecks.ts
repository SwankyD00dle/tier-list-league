import {
  type CreateTieredEntryRequest,
  type CreateTieredEntryResponse,
  createTieredEntryRequestSchema,
  createTieredEntryResponseSchema,
  type SearchTieredEntriesRequest,
  type SearchTieredEntriesResponse,
  searchTieredEntriesRequestSchema,
  searchTieredEntriesResponseSchema,
  type UpdateTieredEntryRequest,
  type UpdateTieredEntryResponse,
  updateTieredEntryRequestSchema,
  updateTieredEntryResponseSchema,
} from "../schema/tiered-entry-schema";
import { matchesSchema } from "./typecheck";

export function isCreateTieredEntryRequest(data: unknown): data is CreateTieredEntryRequest {
  return matchesSchema(createTieredEntryRequestSchema, data);
}

export function isCreateTieredEntryResponse(data: unknown): data is CreateTieredEntryResponse {
  return matchesSchema(createTieredEntryResponseSchema, data);
}

export function isUpdateTieredEntryRequest(data: unknown): data is UpdateTieredEntryRequest {
  return matchesSchema(updateTieredEntryRequestSchema, data);
}

export function isUpdateTieredEntryResponse(data: unknown): data is UpdateTieredEntryResponse {
  return matchesSchema(updateTieredEntryResponseSchema, data);
}

export function isSearchTieredEntriesRequest(data: unknown): data is SearchTieredEntriesRequest {
  return matchesSchema(searchTieredEntriesRequestSchema, data);
}

export function isSearchTieredEntriesResponse(data: unknown): data is SearchTieredEntriesResponse {
  return matchesSchema(searchTieredEntriesResponseSchema, data);
}
