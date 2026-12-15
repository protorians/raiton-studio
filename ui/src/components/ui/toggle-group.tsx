import {ToggleGroup as ToggleGroupPrimitive} from "radix-ui"
import type {ComponentProps} from "react"
import {cn} from "../../lib/utils.ts"

export function ToggleGroup({className, ...props}: ComponentProps<typeof ToggleGroupPrimitive.Root>) {
  return (
    <ToggleGroupPrimitive.Root
      data-slot="toggle-group"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-md border border-border bg-secondary/50 p-0.5",
        className,
      )}
      {...props}
    />
  )
}

export function ToggleGroupItem({className, ...props}: ComponentProps<typeof ToggleGroupPrimitive.Item>) {
  return (
    <ToggleGroupPrimitive.Item
      data-slot="toggle-group-item"
      className={cn(
        "inline-flex h-7 items-center justify-center rounded px-2.5 text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50 data-[state=on]:bg-card data-[state=on]:text-foreground",
        className,
      )}
      {...props}
    />
  )
}
