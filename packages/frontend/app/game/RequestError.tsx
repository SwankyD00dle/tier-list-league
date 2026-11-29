import type { ApiResult } from "@/api/api";
import { SignInForm } from "@/components/SignInForm";
import { Text } from "@/components/Text";

export function RequestError({
  error,
  retry,
}: {
  error: Extract<ApiResult<unknown>, { ok: false }>;
  retry: () => void;
}) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-danger-border bg-danger-surface p-4 text-danger-emphasis"
    >
      <Text as="p" type="inherit">
        {error.status === 401
          ? "Your session has expired. Log in to continue."
          : error.status === 403
            ? "You do not have access to this game. Your membership may have been removed."
            : error.message}
      </Text>
      {error.status === 401 ? (
        <SignInForm onSignedIn={retry} />
      ) : (
        <Text
          as="button"
          type="inherit"
          htmlType="button"
          onClick={retry}
          className="mt-2 underline"
        >
          Try again
        </Text>
      )}
    </div>
  );
}
