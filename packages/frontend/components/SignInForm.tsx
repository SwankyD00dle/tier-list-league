"use client";

import type { MeResponse } from "@tier-list-league/api-schema";
import { type FormEvent, useEffect, useId, useState } from "react";
import { api, apiUrl, routes } from "@/api/api";
import { Button } from "@/components/Button";
import { Text } from "@/components/Text";
import { TextInput } from "@/components/TextInput";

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
      className="w-full max-w-sm rounded-2xl border border-border bg-surface p-6 text-text-primary"
      aria-labelledby={`${id}-title`}
    >
      <Text as="h2" type="inherit" id={`${id}-title`} className="mb-4 font-semibold text-xl">
        {registering ? "Create an account" : "Sign in"}
      </Text>
      <form onSubmit={(event) => void submit(event)} className="flex flex-col gap-4">
        <fieldset disabled={busy} className="flex min-w-0 flex-col gap-4">
          {registering ? (
            <Text as="label" type="inherit" className="flex flex-col gap-1">
              Display name
              <TextInput
                value={name}
                onChange={(event) => setName(event.target.value)}
                autoComplete="nickname"
                required
                maxLength={100}
              />
            </Text>
          ) : null}
          <Text as="label" type="inherit" className="flex flex-col gap-1">
            Email
            <TextInput
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              required
              maxLength={254}
            />
          </Text>
          <Text as="label" type="inherit" className="flex flex-col gap-1">
            Password
            <TextInput
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={registering ? "new-password" : "current-password"}
              required
              minLength={registering ? 15 : 1}
              maxLength={128}
              aria-describedby={registering ? `${id}-password-help` : undefined}
            />
          </Text>
          {registering ? (
            <Text as="p" type="secondary" id={`${id}-password-help`} className="text-sm">
              Use at least 15 characters.
            </Text>
          ) : null}
        </fieldset>
        {error ? (
          <Text as="p" type="dangerStrong" role="alert" className="text-sm">
            {error}
          </Text>
        ) : null}
        <Button
          type="submit"
          disabled={busy || !email.trim() || !password || (registering && !name.trim())}
        >
          {busy ? "Please wait…" : registering ? "Create account" : "Sign in"}
        </Button>
      </form>
      <Button
        variant="tertiary"
        textType="brand"
        type="button"
        disabled={busy}
        onClick={() => {
          setRegistering(!registering);
          setError(null);
          setPassword("");
        }}
        className="mt-4 underline disabled:opacity-50"
      >
        {registering ? "Already have an account? Sign in" : "Create an account"}
      </Button>
      {discord ? (
        <Text
          as="a"
          type="inherit"
          href={apiUrl(routes.discordAuth)}
          className="mt-4 block rounded-lg border border-border-strong px-4 py-2 text-center"
        >
          Continue with Discord
        </Text>
      ) : null}
    </section>
  );
}
