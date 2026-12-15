import type {HTMLAttributes} from "react"
import {cn} from "../../lib/utils.ts"

export function Empty({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="empty"
      className={cn(
        "flex w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-5 py-8 text-center text-xs text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}

export function EmptyHeader({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div data-slot="empty-header" className={cn("flex max-w-sm flex-col items-center gap-2", className)} {...props} />
  )
}

export function EmptyMedia({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="empty-media"
      className={cn(
        "flex size-9 items-center justify-center rounded-lg border border-border bg-secondary text-muted-foreground [&_svg]:size-4",
        className,
      )}
      {...props}
    />
  )
}

export function EmptyTitle({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="empty-title" className={cn("text-sm font-medium text-foreground", className)} {...props} />
}

export function EmptyDescription({className, ...props}: HTMLAttributes<HTMLParagraphElement>) {
  return <p data-slot="empty-description" className={cn("text-xs text-muted-foreground", className)} {...props} />
}

export function EmptyContent({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="empty-content"
      className={cn("flex flex-wrap items-center justify-center gap-2", className)}
      {...props}
    />
  )
}
