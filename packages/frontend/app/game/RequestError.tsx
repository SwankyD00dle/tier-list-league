import type { ApiResult } from "@/api/api";
import { Button } from "@/components/Button";
import { SignInForm } from "@/components/SignInForm";

export function RequestError({
  error,
  retry,
}: {
  error: Extract<ApiResult<unknown>, { ok: false }>;
  retry: () => void;
}) {
  return (
    <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
      <p>
        {error.status === 401
          ? "Your session has expired. Log in to continue."
          : error.status === 403
            ? "You do not have access to this game. Your membership may have been removed."
            : error.message}
      </p>
      {error.status === 401 ? (
        <SignInForm onSignedIn={retry} />
      ) : (
        <Button variant="tertiary" onClick={retry} className="destructive mt-2">
          Try again
        </Button>
      )}
    </div>
  );
}
