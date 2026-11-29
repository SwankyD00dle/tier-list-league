import { randomUUID } from "node:crypto";
import type {
  AuthMethodsResponse,
  CreateGameResponse,
  CreateRoundResponse,
  GetUserResponse,
  MeResponse,
  SubmitTierListResponse,
} from "@tier-list-league/api-schema";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import emailCredential from "../../../../database/schema/email-credential";
import user from "../../../../database/schema/user";
import { createTestApp } from "../../../../test/http-app";
import { allowLoginAttempt } from "../../../auth/login-limit";
import { verifyPassword } from "../../../auth/passwords";
import { verifyAccessToken } from "../../../auth/tokens";
import { resetAuthConfigCache } from "../config";

const password = "A long test passphrase!";
let app: Awaited<ReturnType<typeof createTestApp>>;
async function request<T = unknown>(
  path: string,
  body?: unknown,
  cookie?: string,
  method = body ? "POST" : "GET",
) {
  const response = await fetch(app.origin + path, {
    method,
    headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { response, data: (await response.json()) as T, cookies: response.headers.getSetCookie() };
}
function cookieHeader(cookies: string[]) {
  return cookies.map((value) => value.split(";")[0]).join("; ");
}
async function register(email = `${randomUUID()}@example.com`) {
  const result = await request<MeResponse>("/auth/register", { name: "Player", email, password });
  expect(result.response.status).toBe(201);
  return { ...result, email };
}

beforeAll(async () => {
  for (const key of ["DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET", "DISCORD_REDIRECT_URI"])
    vi.stubEnv(key, undefined);
  vi.stubEnv("JWT_SECRET", randomUUID() + randomUUID());
  vi.stubEnv("COOKIE_SECURE", "false");
  resetAuthConfigCache();
  app = await createTestApp(inject("testDatabaseUrl"));
});
afterAll(async () => {
  try {
    await app?.close();
  } finally {
    vi.unstubAllEnvs();
    resetAuthConfigCache();
  }
});

describe("email/password authentication without Discord", () => {
  it("registers, signs in case-insensitively, refreshes and logs out", async () => {
    const account = await register();
    expect(account.data.discordUserId).toBeNull();
    expect(account.cookies).toHaveLength(2);
    expect(
      account.cookies.every(
        (cookie) => cookie.includes("HttpOnly") && cookie.includes("SameSite=Lax"),
      ),
    ).toBe(true);
    const [stored] = await app.db
      .select()
      .from(emailCredential)
      .where(eq(emailCredential.userId, account.data.id));
    expect(stored?.passwordHash).not.toContain(password);
    expect(stored && (await verifyPassword(password, stored.passwordHash))).toBe(true);
    const me = await request<MeResponse>("/auth/me", undefined, cookieHeader(account.cookies));
    expect(me.data).toEqual(account.data);
    const signedIn = await request<MeResponse>("/auth/sign-in", {
      email: account.email.toUpperCase(),
      password,
    });
    expect(signedIn.response.status).toBe(200);
    expect(signedIn.data.id).toBe(account.data.id);
    const refreshed = await request("/auth/refresh", {}, cookieHeader(signedIn.cookies));
    expect(refreshed.response.status).toBe(200);
    expect(
      (await request<MeResponse>("/auth/me", undefined, cookieHeader(refreshed.cookies))).data.id,
    ).toBe(account.data.id);
    expect(
      (await request("/auth/refresh", {}, cookieHeader(signedIn.cookies))).response.status,
    ).toBe(401);
    expect(
      (await request("/auth/logout", {}, cookieHeader(refreshed.cookies))).response.status,
    ).toBe(200);
    expect(
      (await request("/auth/refresh", {}, cookieHeader(refreshed.cookies))).response.status,
    ).toBe(401);
    const publicUser = await request<GetUserResponse>(
      `/users/${account.data.id}`,
      undefined,
      cookieHeader(account.cookies),
    );
    expect(publicUser.data.user).not.toHaveProperty("email");
    expect(publicUser.data.user).not.toHaveProperty("passwordHash");
  });

  it("rejects invalid credentials without revealing whether an email exists", async () => {
    const account = await register();
    const incorrect = await request<MeResponse>("/auth/sign-in", {
      email: account.email,
      password: "wrong",
    });
    const absent = await request<MeResponse>("/auth/sign-in", {
      email: "absent@example.com",
      password: "wrong",
    });
    expect(incorrect.response.status).toBe(401);
    expect(absent.response.status).toBe(401);
    expect(incorrect.data).toEqual(absent.data);
    expect(incorrect.cookies).toHaveLength(0);
  });

  it("rejects weak passwords and cross-site form content types", async () => {
    expect(
      (
        await request<MeResponse>("/auth/register", {
          name: "Player",
          email: "weak@example.com",
          password: "short",
        })
      ).response.status,
    ).toBe(400);
    const response = await fetch(`${app.origin}/auth/sign-in`, {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: JSON.stringify({ email: "a@example.com", password }),
    });
    expect(response.status).toBe(415);
  });

  it("handles competing registrations atomically without orphan users", async () => {
    const email = `${randomUUID()}@example.com`;
    const before = await app.db.select().from(user);
    const results = await Promise.all(
      [email, email.toUpperCase()].map((email) =>
        request<MeResponse>("/auth/register", { name: "Player", email, password }),
      ),
    );
    expect(results.map((r) => r.response.status).sort()).toEqual([201, 409]);
    expect(await app.db.select().from(user)).toHaveLength(before.length + 1);
    expect(
      await app.db.select().from(emailCredential).where(eq(emailCredential.email, email)),
    ).toHaveLength(1);
  });

  it("limits attempts across concurrent requests before password work", async () => {
    const email = `${randomUUID()}@example.com`;
    const attempts = await Promise.all(
      Array.from({ length: 12 }, () => allowLoginAttempt(app.db, email)),
    );
    expect(attempts.filter(Boolean)).toHaveLength(10);
    const denied = await request<MeResponse>("/auth/sign-in", { email, password });
    expect(denied.response.status).toBe(429);
    expect(denied.cookies).toHaveLength(0);
  });

  it("disables Discord endpoints until all configuration is present", async () => {
    expect((await request<AuthMethodsResponse>("/auth/methods")).data).toEqual({
      ok: true,
      emailPassword: true,
      discord: false,
    });
    expect((await request("/auth/discord")).response.status).toBe(404);
    expect((await request("/auth/discord/callback?code=x&state=x")).response.status).toBe(404);
    vi.stubEnv("DISCORD_CLIENT_ID", "client");
    expect((await request<AuthMethodsResponse>("/auth/methods")).data.discord).toBe(false);
    vi.stubEnv("DISCORD_CLIENT_SECRET", "secret");
    vi.stubEnv("DISCORD_REDIRECT_URI", "http://localhost/callback");
    expect((await request<AuthMethodsResponse>("/auth/methods")).data).toEqual({
      ok: true,
      emailPassword: true,
      discord: true,
    });
    const redirect = await fetch(`${app.origin}/auth/discord`, { redirect: "manual" });
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get("location")).toContain("discord.com");
    for (const key of ["DISCORD_CLIENT_ID", "DISCORD_CLIENT_SECRET", "DISCORD_REDIRECT_URI"])
      vi.stubEnv(key, undefined);
  });

  it("uses one user identity for email credentials and a future linked Discord login", async () => {
    const account = await register();
    await app.db
      .update(user)
      .set({ discordUserId: "future-discord-id" })
      .where(eq(user.id, account.data.id));
    const login = await request<MeResponse>("/auth/sign-in", { email: account.email, password });
    expect(login.data).toMatchObject({ id: account.data.id, discordUserId: "future-discord-id" });
    const token = login.cookies
      .find((c) => c.startsWith("access_token="))
      ?.split(";")[0]
      ?.slice("access_token=".length);
    expect(token && (await verifyAccessToken(token))).toMatchObject({ sub: account.data.id });
  });

  it("allows an email account to create a game and submit the host tier list", async () => {
    const host = await register();
    const player = await register();
    const cookies = cookieHeader(host.cookies);
    const created = await request<CreateGameResponse>(
      "/games",
      { name: "Email game", description: "", roundCount: 1 },
      cookies,
    );
    expect(created.response.status).toBe(201);
    const gameId = created.data.game.id;
    expect(
      (await request(`/games/${gameId}/participants`, { userId: player.data.id }, cookies)).response
        .status,
    ).toBe(200);
    const round = await request<CreateRoundResponse>(
      `/games/${gameId}/rounds`,
      { hostedBy: host.data.id, topic: "Snacks" },
      cookies,
    );
    expect(round.response.status).toBe(201);
    const tiers = await request<SubmitTierListResponse>(
      `/rounds/${round.data.round.id}/tier-lists`,
      {
        userId: host.data.id,
        entries: Object.entries({
          SS: ["Pizza"],
          S: [],
          A: [],
          B: [],
          C: [],
          D: [],
          E: [],
          F: [],
        }).map(([label, data]) => ({
          label,
          entries: data.map((label) => ({ label, photoUrl: null })),
        })),
      },
      cookies,
    );
    expect(tiers.response.status).toBe(201);
    expect(tiers.data.role).toBe("host");
  });
});
