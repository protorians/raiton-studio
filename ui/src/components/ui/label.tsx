import {Label as LabelPrimitive} from "radix-ui"
import type {LabelHTMLAttributes} from "react"
import {cn} from "../../lib/utils.ts"

export function Label({className, ...props}: LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground select-none peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  )
}
