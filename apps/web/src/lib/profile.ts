"use client";

import { useCallback, useEffect, useState } from "react";
import type { TokenId } from "@/components/ui/TokenBadge";
import { TOKENS } from "@/components/ui/TokenBadge";

export interface GuestProfile {
  name: string;
  token: TokenId;
}

export const PROFILE_STORAGE_KEY = "dmk.profile";
export const DEFAULT_PROFILE: GuestProfile = { name: "", token: "rickshaw" };
export const NAME_MIN = 2;
export const NAME_MAX = 24;

export function normalizeGuestName(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

/** Empty is allowed (a default guest name is used). Otherwise 2 to 24 characters. */
export function isValidGuestName(raw: string): boolean {
  const name = normalizeGuestName(raw);
  return name.length === 0 || (name.length >= NAME_MIN && name.length <= NAME_MAX);
}

function isTokenId(value: unknown): value is TokenId {
  return TOKENS.some((token) => token.id === value);
}

export function loadGuestProfile(): GuestProfile {
  if (typeof window === "undefined") return DEFAULT_PROFILE;
  try {
    const parsed = JSON.parse(
      window.localStorage.getItem(PROFILE_STORAGE_KEY) ?? "null",
    ) as Partial<GuestProfile> | null;
    if (!parsed || typeof parsed !== "object") return DEFAULT_PROFILE;
    return {
      name:
        typeof parsed.name === "string" ? normalizeGuestName(parsed.name).slice(0, NAME_MAX) : "",
      token: isTokenId(parsed.token) ? parsed.token : DEFAULT_PROFILE.token,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveGuestProfile(profile: GuestProfile): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Storage may be blocked; the in-memory profile still works for this page.
  }
}

export function useGuestProfile() {
  const [profile, setProfile] = useState<GuestProfile>(DEFAULT_PROFILE);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setProfile(loadGuestProfile());
    setReady(true);
  }, []);

  const updateProfile = useCallback((patch: Partial<GuestProfile>) => {
    setProfile((previous) => {
      const next: GuestProfile = {
        name:
          patch.name !== undefined
            ? normalizeGuestName(patch.name).slice(0, NAME_MAX)
            : previous.name,
        token: patch.token !== undefined ? patch.token : previous.token,
      };
      saveGuestProfile(next);
      return next;
    });
  }, []);

  return { profile, updateProfile, ready };
}
