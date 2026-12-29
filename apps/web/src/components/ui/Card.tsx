import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type CardTone = "surface" | "glass" | "cream" | "soft";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  tone?: CardTone;
}

const TONE: Record<CardTone, string> = {
  surface: "bg-surface",
  glass: "glass-bar",
  cream: "bg-cream",
  soft: "bg-soft",
};

export function Card({ tone = "surface", className, ...rest }: CardProps) {
  return (
    <div
      className={cn("rounded-card border border-line p-5 shadow-soft", TONE[tone], className)}
      {...rest}
    />
  );
}
