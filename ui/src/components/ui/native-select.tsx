import {ChevronDown} from "lucide-react"
import type {SelectHTMLAttributes} from "react"
import {cn} from "../../lib/utils.ts"

export interface NativeSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {}

export function NativeSelect({className, children, ...props}: NativeSelectProps) {
  return (
    <div className="relative w-full">
      <select
        data-slot="native-select"
        className={cn(
          "flex h-9 w-full appearance-none rounded-md border border-border bg-input px-3 py-1.5 pr-8 text-sm text-foreground outline-none transition-colors focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 [&_option]:bg-popover [&_option]:text-popover-foreground",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  )
}
