import type {HTMLAttributes} from "react"
import {cn} from "../../lib/utils.ts"

export function Skeleton({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="skeleton" className={cn("animate-pulse rounded-md bg-secondary", className)} {...props} />
}
