// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/api";
import { SignInForm } from "../components/SignInForm";

vi.mock("../api/api", () => ({
  api: { authMethods: vi.fn(), register: vi.fn(), signIn: vi.fn() },
  apiUrl: (p: string) => p,
  routes: { discordAuth: "/api/auth/discord" },
}));
const identity = {
  ok: true as const,
  id: "user",
  name: "Alex",
  discordUserId: null,
  avatarUrl: null,
};
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(api.authMethods).mockResolvedValue({
    ok: true,
    status: 200,
    data: { ok: true, emailPassword: true, discord: false },
  });
});
afterEach(cleanup);
function fill() {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "alex@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "A long passphrase!" } });
}

describe("email sign-in form", () => {
  it("signs in with email without requiring Discord", async () => {
    vi.mocked(api.signIn).mockResolvedValue({ ok: true, status: 200, data: identity });
    const onSignedIn = vi.fn();
    render(createElement(SignInForm, { onSignedIn }));
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith(identity));
    expect(api.signIn).toHaveBeenCalledWith({
      email: "alex@example.com",
      password: "A long passphrase!",
    });
    expect(screen.queryByRole("link", { name: "Continue with Discord" })).toBeNull();
    expect(screen.getByLabelText("Password")).toHaveProperty("value", "");
  });
  it("registers with a display name and no verification step", async () => {
    vi.mocked(api.register).mockResolvedValue({ ok: true, status: 201, data: identity });
    const onSignedIn = vi.fn();
    render(createElement(SignInForm, { onSignedIn }));
    fireEvent.click(screen.getByRole("button", { name: "Create an account" }));
    fill();
    fireEvent.change(screen.getByLabelText("Display name"), { target: { value: "Alex" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith(identity));
    expect(api.register).toHaveBeenCalledWith({
      name: "Alex",
      email: "alex@example.com",
      password: "A long passphrase!",
    });
  });
  it("shows Discord only when enabled by the backend", async () => {
    vi.mocked(api.authMethods).mockResolvedValue({
      ok: true,
      status: 200,
      data: { ok: true, emailPassword: true, discord: true },
    });
    render(createElement(SignInForm, { onSignedIn: vi.fn() }));
    expect(
      (await screen.findByRole("link", { name: "Continue with Discord" })).getAttribute("href"),
    ).toBe("/api/auth/discord");
  });
  it("shows invalid credential errors and allows retry", async () => {
    vi.mocked(api.signIn).mockResolvedValue({
      ok: false,
      status: 401,
      code: "INVALID_CREDENTIALS",
      message: "Email or password is incorrect",
    });
    const onSignedIn = vi.fn();
    render(createElement(SignInForm, { onSignedIn }));
    fill();
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    await screen.findByRole("alert");
    expect(onSignedIn).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Sign in" })).toHaveProperty("disabled", false);
  });
});
