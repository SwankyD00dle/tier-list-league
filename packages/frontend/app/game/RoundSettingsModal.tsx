"use client";
import type { GetGameResponse, GetRoundResponse } from "@tier-list-league/api-schema";
import { useState } from "react";
import { type ApiResult, api } from "@/api/api";
import { Button } from "@/components/Button";
import { Modal } from "@/components/Modal";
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
          <label className="flex flex-col gap-1">
            Host
            <select
              className={inputClasses}
              aria-label="Host"
              required
              value={host}
              onChange={(event) => setHost(event.target.value)}
            >
              <option value="" disabled>
                Choose a host
              </option>
              {game.participants.map((id) => (
                <option key={id} value={id}>
                  {name(id)}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            Guessing deadline
            <TextInput
              type="datetime-local"
              value={deadline}
              onChange={(event) => setDeadline(event.target.value)}
            />
          </label>
          <p className="text-gray-600 text-sm">
            Local time. Leave blank for a fresh {game.timeoutDays}-day window when the host submits.
            Settings lock after submission.
          </p>
        </fieldset>
        {error ? (
          <p role="alert" className="text-red-700">
            {error.message}
            {error.status === 401 ? " Close this dialog to sign in again." : ""}
          </p>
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
