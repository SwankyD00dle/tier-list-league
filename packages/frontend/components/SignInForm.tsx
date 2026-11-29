"use client";

import type { MeResponse } from "@tier-list-league/api-schema";
import { type FormEvent, useEffect, useId, useState } from "react";
import { api, apiUrl, routes } from "@/api/api";

type SignInFormProps = { onSignedIn: (user: MeResponse) => void };

export function SignInForm({ onSignedIn }: SignInFormProps) {
  const id = useId();
  const [registering, setRegistering] = useState(false);
  const [discord, setDiscord] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void api.authMethods().then((result) => {
      if (!cancelled && result.ok) setDiscord(result.data.discord);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    const credentials = { email: email.trim(), password };
    const result = registering
      ? await api.register({ ...credentials, name: name.trim() })
      : await api.signIn(credentials);
    setBusy(false);
    if (result.ok) {
      setPassword("");
      onSignedIn(result.data);
    } else setError(result.message);
  }

  return (
    <section
      className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-6 text-gray-900"
      aria-labelledby={`${id}-title`}
    >
      <h2 id={`${id}-title`} className="mb-4 font-semibold text-xl">
        {registering ? "Create an account" : "Sign in"}
      </h2>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4">
          {registering ? (
            <label className="flex flex-col gap-1">
              Display name
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="nickname"
                required
                maxLength={100}
                className="rounded-lg border border-gray-300 px-3 py-2"
              />
            </label>
          ) : null}
          <label className="flex flex-col gap-1">
            Email
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              required
              maxLength={254}
              className="rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>
          <label className="flex flex-col gap-1">
            Password
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={registering ? "new-password" : "current-password"}
              required
              minLength={registering ? 15 : 1}
              maxLength={128}
              aria-describedby={registering ? `${id}-password-help` : undefined}
              className="rounded-lg border border-gray-300 px-3 py-2"
            />
          </label>
          {registering ? (
            <p id={`${id}-password-help`} className="text-gray-600 text-sm">
              Use at least 15 characters.
            </p>
          ) : null}
        </fieldset>
        {error ? (
          <p role="alert" className="text-red-700 text-sm">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={busy || !email.trim() || !password || (registering && !name.trim())}
          className="rounded-lg bg-[#5865F2] px-4 py-2 font-medium text-white disabled:opacity-50"
        >
          {busy ? "Please wait…" : registering ? "Create account" : "Sign in"}
        </button>
      </form>
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          setRegistering(!registering);
          setError(null);
          setPassword("");
        }}
        className="mt-4 text-[#5865F2] underline disabled:opacity-50"
      >
        {registering ? "Already have an account? Sign in" : "Create an account"}
      </button>
      {discord ? (
        <a
          href={apiUrl(routes.discordAuth)}
          className="mt-4 block rounded-lg border border-gray-300 px-4 py-2 text-center"
        >
          Continue with Discord
        </a>
      ) : null}
    </section>
  );
}
