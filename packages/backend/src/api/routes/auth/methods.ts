import { apiRequestSchema, authMethodsResponseSchema } from "@tier-list-league/api-schema";
import type { BaseHandlerConfig } from "../../handler";
import { defineRoute } from "../../route-helper";
import { getDiscordConfig } from "./config";

export const getAuthMethods = (config: BaseHandlerConfig) =>
  defineRoute(config.log, {
    summary: "Available sign-in methods",
    description: "Return enabled methods without exposing configuration values.",
    tags: ["Auth"],
    request: apiRequestSchema,
    response: authMethodsResponseSchema,
    handler: async (_req, res) => {
      res.setHeader("cache-control", "no-store");
      return res.status(200).json({ ok: true, emailPassword: true, discord: !!getDiscordConfig() });
    },
  });
