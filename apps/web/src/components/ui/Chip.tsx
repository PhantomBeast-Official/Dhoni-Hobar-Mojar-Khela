import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type ChipTone = "neutral" | "green" | "red" | "amber" | "info";

const TONES: Record<ChipTone, string> = {
  neutral: "bg-soft text-ink border-line",
  green: "bg-green-soft text-green border-transparent",
  red: "bg-red-soft text-red border-transparent",
  amber: "bg-amber-soft text-ink border-transparent",
  info: "bg-soft text-lagoon border-transparent",
};

export interface ChipProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: ChipTone;
}

export function Chip({ tone = "neutral", className, ...rest }: ChipProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-bold leading-snug",
        TONES[tone],
        className,
      )}
      {...rest}
    />
  );
}
