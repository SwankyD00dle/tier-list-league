import type { db } from "../../database/client";
import type { ApiResponse } from "../route-helper";
import { getAuthConfig } from "../routes/auth/config";
import { ACCESS_TOKEN_COOKIE, authCookieOptions, REFRESH_TOKEN_COOKIE } from "./cookies";
import { type AccessTokenPayload, createRefreshToken, signAccessToken } from "./tokens";

export async function createSession(database: Pick<typeof db, "insert">, user: AccessTokenPayload) {
  const accessToken = await signAccessToken(user);
  const refresh = await createRefreshToken(database, user.sub);
  return { accessToken, refreshToken: refresh.token };
}
export function setSessionCookies<T>(
  res: ApiResponse<T>,
  session: { accessToken: string; refreshToken: string },
) {
  const config = getAuthConfig();
  res.setCookie(
    ACCESS_TOKEN_COOKIE,
    session.accessToken,
    authCookieOptions(config.accessTokenTtlSeconds),
  );
  res.setCookie(
    REFRESH_TOKEN_COOKIE,
    session.refreshToken,
    authCookieOptions(config.refreshTokenTtlSeconds),
  );
}
