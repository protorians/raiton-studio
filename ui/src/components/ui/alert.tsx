import {cva, type VariantProps} from "class-variance-authority"
import type {HTMLAttributes} from "react"
import {cn} from "../../lib/utils.ts"

export const alertVariants = cva(
  "relative flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-xs [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border-border bg-card text-card-foreground",
        destructive: "border-destructive/35 bg-destructive/8 text-destructive [&>svg]:text-destructive",
        warning: "border-warning/35 bg-warning/8 text-warning [&>svg]:text-warning",
        success: "border-success/35 bg-success/8 text-success [&>svg]:text-success",
      },
    },
    defaultVariants: {variant: "default"},
  },
)

export interface AlertProps extends HTMLAttributes<HTMLDivElement>, VariantProps<typeof alertVariants> {}

export function Alert({className, variant, ...props}: AlertProps) {
  return <div role="alert" data-slot="alert" className={cn(alertVariants({variant}), className)} {...props} />
}

export function AlertTitle({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="alert-title" className={cn("font-medium leading-tight", className)} {...props} />
}

export function AlertDescription({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div data-slot="alert-description" className={cn("text-xs leading-relaxed opacity-90", className)} {...props} />
  )
}
