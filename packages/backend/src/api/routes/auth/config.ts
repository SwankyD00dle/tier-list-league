export interface AuthConfig {
  jwtSecret: string;
  frontendUrl: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlSeconds: number;
  cookieSecure: boolean;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (value === undefined || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

let cached: AuthConfig | undefined;

export function getAuthConfig(): AuthConfig {
  if (cached) {
    return cached;
  }

  const frontendUrl = process.env.FRONTEND_URL ?? "http://localhost:3000";
  const accessTokenTtlSeconds = Number(process.env.ACCESS_TOKEN_TTL_SECONDS ?? 900);
  const refreshTokenTtlSeconds = Number(process.env.REFRESH_TOKEN_TTL_SECONDS ?? 2_592_000);
  const cookieSecure = process.env.COOKIE_SECURE === "true";

  cached = {
    jwtSecret: requireEnv("JWT_SECRET"),
    frontendUrl,
    accessTokenTtlSeconds,
    refreshTokenTtlSeconds,
    cookieSecure,
  };

  return cached;
}

/** Test helper to reset cached config between cases. */
export function resetAuthConfigCache(): void {
  cached = undefined;
}

/** Discord is enabled only when all three settings are provided. */
export function getDiscordConfig() {
  const discordClientId = process.env.DISCORD_CLIENT_ID?.trim();
  const discordClientSecret = process.env.DISCORD_CLIENT_SECRET?.trim();
  const discordRedirectUri = process.env.DISCORD_REDIRECT_URI?.trim();
  return discordClientId && discordClientSecret && discordRedirectUri
    ? { discordClientId, discordClientSecret, discordRedirectUri }
    : undefined;
}
