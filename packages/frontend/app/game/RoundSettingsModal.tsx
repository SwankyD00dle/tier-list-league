"use client";

import type { GetGameResponse, GetRoundResponse } from "@tier-list-league/api-schema";
import { useState } from "react";
import { type ApiResult, api } from "@/api/api";
import { Button } from "@/components/Button";
import { Modal } from "@/components/Modal";
import { Text } from "@/components/Text";
import { inputClasses, TextInput } from "@/components/TextInput";

function localDate(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
export function RoundSettingsModal({
  round,
  game,
  name,
  onClose,
  onSaved,
  onRefresh,
  disabled = false,
}: {
  round: GetRoundResponse["round"];
  game: GetGameResponse["game"];
  name: (id: string) => string;
  onClose: () => void;
  onSaved: () => void;
  onRefresh: () => void;
  disabled?: boolean;
}) {
  const [host, setHost] = useState(round.hostedBy ?? "");
  const [deadline, setDeadline] = useState(localDate(round.endsAt));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Extract<ApiResult<unknown>, { ok: false }> | null>(null);
  return (
    <Modal
      onClose={onClose}
      closeDisabled={busy}
      onSubmit={async (event) => {
        event.preventDefault();
        if (disabled || busy || !host) return;
        setBusy(true);
        setError(null);
        const result = await api.updateRound(round.id, {
          hostedBy: host,
          endsAt: deadline ? new Date(deadline).toISOString() : null,
        });
        setBusy(false);
        if (result.ok) onSaved();
        else {
          setError(result);
          onRefresh();
        }
      }}
    >
      <Modal.Header>Round settings</Modal.Header>
      <Modal.Content>
        <fieldset disabled={busy || disabled} className="flex flex-col gap-4">
          <Text as="label" type="inherit" className="flex flex-col gap-1">
            Host
            <Text
              as="select"
              type="inherit"
              className={inputClasses}
              aria-label="Host"
              required
              value={host}
              onChange={(event) => setHost(event.target.value)}
            >
              <Text as="option" type="inherit" value="" disabled>
                Choose a host
              </Text>
              {game.participants.map((id) => (
                <Text as="option" type="inherit" key={id} value={id}>
                  {name(id)}
                </Text>
              ))}
            </Text>
          </Text>
          <Text as="label" type="inherit" className="flex flex-col gap-1">
            Guessing deadline
            <TextInput
              type="datetime-local"
              value={deadline}
              onChange={(event) => setDeadline(event.target.value)}
            />
          </Text>
          <Text as="p" type="secondary" className="text-sm">
            Local time. Leave blank for a fresh {game.timeoutDays}-day window when the host submits.
            Settings lock after submission.
          </Text>
        </fieldset>
        {error ? (
          <Text as="p" type="dangerStrong" role="alert">
            {error.message}
            {error.status === 401 ? " Close this dialog to sign in again." : ""}
          </Text>
        ) : null}
      </Modal.Content>
      <Modal.Footer>
        <Button type="submit" disabled={disabled || busy || !game.participants.includes(host)}>
          {busy ? "Saving…" : "Save round settings"}
        </Button>
      </Modal.Footer>
    </Modal>
  );
}
