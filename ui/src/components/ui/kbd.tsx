import type {HTMLAttributes} from "react"
import {cn} from "../../lib/utils.ts"

export function Kbd({className, ...props}: HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded border border-border bg-secondary px-1.5 font-mono text-[10px] text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}
