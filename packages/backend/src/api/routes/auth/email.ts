import { randomUUID } from "node:crypto";
import {
  isRegisterRequest,
  isSignInRequest,
  meResponseSchema,
  registerRequestSchema,
  signInRequestSchema,
} from "@tier-list-league/api-schema";
import { eq } from "drizzle-orm";
import emailCredential from "../../../database/schema/email-credential";
import user from "../../../database/schema/user";
import { allowLoginAttempt } from "../../auth/login-limit";
import { hashPassword, verifyPassword } from "../../auth/passwords";
import { createSession, setSessionCookies } from "../../auth/session";
import type { BaseHandlerConfig } from "../../handler";
import { defineRoute, requestSchemaFailure } from "../../route-helper";

export const emailAuth = (config: BaseHandlerConfig, mode: "register" | "sign-in") =>
  defineRoute(config.log, {
    summary: mode === "register" ? "Register with email" : "Sign in with email",
    description: "Authenticate an email/password credential and issue session cookies.",
    tags: ["Auth"],
    request: mode === "register" ? registerRequestSchema : signInRequestSchema,
    response: meResponseSchema,
    handler: async (req, res) => {
      res.setHeader("cache-control", "no-store");
      // JSON-only credential requests prevent cross-site form submissions from logging users in.
      const contentType = req.headers?.["content-type"];
      if (
        typeof contentType !== "string" ||
        contentType.split(";")[0]?.trim().toLowerCase() !== "application/json"
      )
        return res
          .status(415)
          .json({ ok: false, code: "JSON_REQUIRED", message: "Send credentials as JSON" });
      if (
        !isSignInRequest(req) ||
        (mode === "register" && (!isRegisterRequest(req) || !req.body.name.trim()))
      )
        return requestSchemaFailure(res);
      const email = req.body.email.toLowerCase();
      try {
        if (!(await allowLoginAttempt(config.db, email)))
          return res.status(429).json({
            ok: false,
            code: "TOO_MANY_ATTEMPTS",
            message: "Too many attempts. Try again in 15 minutes.",
          });
        let identity: {
          id: string;
          name: string;
          discordUserId: string | null;
          avatarUrl: string | null;
        };
        let session: Awaited<ReturnType<typeof createSession>>;
        if (mode === "register" && isRegisterRequest(req)) {
          const passwordHash = await hashPassword(req.body.password);
          const result = await config.db.transaction(async (tx) => {
            const [created] = await tx
              .insert(user)
              .values({ id: randomUUID(), name: req.body.name.trim() })
              .returning({
                id: user.id,
                name: user.name,
                avatarUrl: user.avatarUrl,
                discordUserId: user.discordUserId,
              });
            if (!created) throw new Error("USER_INSERT_FAILED");
            const [credential] = await tx
              .insert(emailCredential)
              .values({ userId: created.id, email, passwordHash })
              .onConflictDoNothing()
              .returning({ userId: emailCredential.userId });
            if (!credential) throw new Error("EMAIL_UNAVAILABLE");
            const session = await createSession(tx, {
              sub: created.id,
              discordUserId: created.discordUserId,
            });
            return { identity: created, session };
          });
          ({ identity, session } = result);
        } else {
          const [found] = await config.db
            .select({
              id: user.id,
              name: user.name,
              avatarUrl: user.avatarUrl,
              discordUserId: user.discordUserId,
              passwordHash: emailCredential.passwordHash,
            })
            .from(emailCredential)
            .innerJoin(user, eq(emailCredential.userId, user.id))
            .where(eq(emailCredential.email, email))
            .limit(1);
          const valid = await verifyPassword(req.body.password, found?.passwordHash);
          if (!found || !valid)
            return res.status(401).json({
              ok: false,
              code: "INVALID_CREDENTIALS",
              message: "Email or password is incorrect",
            });
          identity = {
            avatarUrl: found.avatarUrl,
            id: found.id,
            name: found.name,
            discordUserId: found.discordUserId,
          };
          session = await createSession(config.db, {
            sub: found.id,
            discordUserId: found.discordUserId,
          });
        }
        setSessionCookies(res, session);
        return res.status(mode === "register" ? 201 : 200).json({ ok: true, ...identity });
      } catch (error) {
        if (error instanceof Error && error.message === "EMAIL_UNAVAILABLE")
          return res.status(409).json({
            ok: false,
            code: "EMAIL_UNAVAILABLE",
            message: "Unable to register this email. Try signing in.",
          });
        // Database errors can include bound credential values; never log them.
        config.log.error({ mode }, "Email authentication failed");
        return res.status(500).json({
          ok: false,
          code: "INTERNAL_ERROR",
          message: "Unable to complete authentication",
        });
      }
    },
  });
