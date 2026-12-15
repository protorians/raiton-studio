import {LoaderCircle} from "lucide-react"
import type {HTMLAttributes} from "react"
import {cn} from "../../lib/utils.ts"

export function Spinner({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="status"
      aria-label="Loading"
      data-slot="spinner"
      className={cn("inline-flex text-muted-foreground", className)}
      {...props}
    >
      <LoaderCircle className="size-4 animate-spin" />
    </div>
  )
}
