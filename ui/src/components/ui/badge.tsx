import {cva, type VariantProps} from "class-variance-authority"
import type {HTMLAttributes} from "react"
import {cn} from "../../lib/utils.ts"

export const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4 transition-colors [&>svg]:size-3",
  {
    variants: {
      variant: {
        default: "border-primary/30 bg-primary/12 text-primary-soft",
        secondary: "border-border bg-secondary text-muted-foreground",
        outline: "border-border bg-transparent text-muted-foreground",
        success: "border-success/30 bg-success/10 text-success",
        warning: "border-warning/30 bg-warning/10 text-warning",
        destructive: "border-destructive/35 bg-destructive/12 text-destructive",
        info: "border-info/30 bg-info/12 text-info",
      },
    },
    defaultVariants: {variant: "default"},
  },
)

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({className, variant, ...props}: BadgeProps) {
  return <span data-slot="badge" className={cn(badgeVariants({variant}), className)} {...props} />
}
