import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "@presentation/lib/utils";

const alertVariants = cva("rounded-lg border px-4 py-3 text-sm", {
  variants: {
    variant: {
      default: "border-border bg-secondary/50 text-foreground",
      success: "border-emerald-500/40 bg-emerald-950/40 text-emerald-200",
      warning: "border-amber-500/40 bg-amber-950/40 text-amber-200",
      destructive: "border-destructive/50 bg-destructive/15 text-red-200",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});

export interface AlertProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {}

export function Alert({ className, variant, ...props }: AlertProps) {
  return <div role="alert" className={cn(alertVariants({ variant, className }))} {...props} />;
}
