import { afterEach, describe, expect, it, vi } from "vitest";
import { discordAvatarUrl, fetchDiscordUser } from "../discord";

afterEach(() => vi.unstubAllGlobals());

describe("Discord profile pictures", () => {
  it.each(["abc123", "a_abc123"])("uses the CDN for avatar hash %s", async (avatar) => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            id: "123456789012345678",
            username: "ryan",
            avatar,
            discriminator: "0",
          }),
        ),
      ),
    );
    const user = await fetchDiscordUser("private-token");
    expect(discordAvatarUrl(user)).toBe(
      `https://cdn.discordapp.com/avatars/123456789012345678/${avatar}.webp?size=128&animated=true`,
    );
  });

  it.each([
    ["0", "2"],
    ["1234", "4"],
  ])("uses Discord's account picture without a custom avatar (%s)", (discriminator, index) => {
    expect(
      discordAvatarUrl({
        id: "175928847299117063",
        username: "ryan",
        global_name: null,
        avatar: null,
        discriminator,
      }),
    ).toBe(`https://cdn.discordapp.com/embed/avatars/${index}.png`);
  });
});
