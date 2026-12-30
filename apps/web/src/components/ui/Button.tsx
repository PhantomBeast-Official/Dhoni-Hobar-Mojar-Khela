import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "brand" | "secondary" | "ghost" | "danger";
export type ButtonSize = "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: "bg-green text-white hover:bg-green-2 active:bg-green-dark",
  brand: "bg-red text-white hover:bg-danger active:bg-danger",
  secondary: "border border-line bg-surface text-ink hover:bg-soft",
  ghost: "bg-transparent text-green hover:bg-green-soft",
  danger: "bg-red text-white hover:bg-danger",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  md: "min-h-12 min-w-12 px-5 text-base sm:min-h-11 sm:min-w-11",
  lg: "min-h-13 min-w-13 px-7 text-lg sm:min-h-12",
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", size = "md", fullWidth = false, className, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "btn-lip inline-flex select-none items-center justify-center gap-2 rounded-btn font-bold leading-tight transition-[background-color,box-shadow,transform] duration-150",
        "disabled:opacity-55",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth && "w-full",
        className,
      )}
      {...rest}
    />
  );
});
