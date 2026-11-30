"use client";

import type { MeResponse } from "@tier-list-league/api-schema";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/api/api";
import { Button } from "@/components/Button";
import { SignInForm } from "@/components/SignInForm";
import { Text } from "@/components/Text";

export default function Home() {
  const [user, setUser] = useState<MeResponse | null>(null);
  const [ready, setReady] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadSession() {
      const result = await api.me();
      if (!cancelled) {
        setUser(result.ok ? result.data : null);
        setReady(true);
      }
    }

    void loadSession();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await api.logout();
    } finally {
      setUser(null);
      setLoggingOut(false);
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface text-text-primary">
      <Text as="h1" type="inherit" className="font-bold text-4xl tracking-tight">
        Tier List League
      </Text>
      {!ready ? (
        <Text as="p" type="secondary" className="text-lg">
          Loading…
        </Text>
      ) : user ? (
        <>
          <Text as="p" type="secondary" className="text-lg">
            Welcome, {user.name}.
          </Text>
          <div className="flex items-center gap-3">
            <Link href="/game" className="rounded-lg bg-brand px-4 py-2 font-medium text-surface">
              <Text type="inherit">Go to my games</Text>
            </Link>
            <Button
              variant="unstyled"
              textType="primary"
              type="button"
              onClick={() => void handleLogout()}
              disabled={loggingOut}
              className="rounded-lg border border-border-strong px-4 py-2 font-medium transition-opacity disabled:opacity-50"
            >
              Log out
            </Button>
          </div>
        </>
      ) : (
        <SignInForm onSignedIn={setUser} />
      )}
    </main>
  );
}
