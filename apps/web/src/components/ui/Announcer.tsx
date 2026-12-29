"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";

interface AnnouncerValue {
  announce: (message: string, urgent?: boolean) => void;
}

const AnnouncerContext = createContext<AnnouncerValue>({ announce: () => undefined });

/** One polite live region plus one assertive live region for the whole app. */
export function Announcer({ children }: { children: ReactNode }) {
  const [polite, setPolite] = useState("");
  const [assertive, setAssertive] = useState("");

  const announce = useCallback((message: string, urgent = false) => {
    if (urgent) setAssertive(message);
    else setPolite(message);
  }, []);

  const value = useMemo<AnnouncerValue>(() => ({ announce }), [announce]);

  return (
    <AnnouncerContext.Provider value={value}>
      {children}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">
        {polite}
      </div>
      <div role="alert" aria-live="assertive" aria-atomic="true" className="sr-only">
        {assertive}
      </div>
    </AnnouncerContext.Provider>
  );
}

export function useAnnounce(): AnnouncerValue["announce"] {
  return useContext(AnnouncerContext).announce;
}
