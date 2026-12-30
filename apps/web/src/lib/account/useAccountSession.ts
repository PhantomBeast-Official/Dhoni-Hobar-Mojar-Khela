"use client";

import { useCallback, useEffect, useState } from "react";
import { accountErrorCode, type AccountClient, type AccountInfo } from "@/lib/account";

export type AccountSession =
  | { status: "loading" }
  | { status: "guest" }
  | { status: "disabled" }
  | { status: "authed"; account: AccountInfo }
  | { status: "error"; code: string };

/** Loads the current account session from the HttpOnly cookie when accounts are enabled. */
export function useAccountSession(enabled: boolean, client: AccountClient) {
  const [session, setSession] = useState<AccountSession>(
    enabled ? { status: "loading" } : { status: "disabled" },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setSession({ status: "disabled" });
      return;
    }
    let cancelled = false;
    setSession({ status: "loading" });
    client
      .me()
      .then((result) => {
        if (!cancelled) setSession({ status: "authed", account: result.account });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        const code = accountErrorCode(error);
        if (code === "UNAUTHENTICATED") setSession({ status: "guest" });
        else if (code === "FEATURE_DISABLED") setSession({ status: "disabled" });
        else setSession({ status: "error", code });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt, client, enabled]);

  const reload = useCallback(() => setAttempt((value) => value + 1), []);
  const setAccount = useCallback(
    (account: AccountInfo) => setSession({ status: "authed", account }),
    [],
  );
  const clear = useCallback(() => setSession({ status: "guest" }), []);

  return { session, reload, setAccount, clear };
}
