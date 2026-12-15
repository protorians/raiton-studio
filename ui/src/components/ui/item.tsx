import type {ElementType, HTMLAttributes} from "react"
import {cn} from "../../lib/utils.ts"

export function ItemGroup({className, ...props}: HTMLAttributes<HTMLUListElement>) {
  return <ul data-slot="item-group" className={cn("flex list-none flex-col gap-2 p-0", className)} {...props} />
}

export function Item({className, as: Tag = "li", ...props}: HTMLAttributes<HTMLElement> & {as?: ElementType}) {
  return (
    <Tag
      data-slot="item"
      className={cn(
        "flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-3.5 py-2.5 text-xs transition-colors hover:border-border-strong",
        className,
      )}
      {...props}
    />
  )
}

export function ItemMedia({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="item-media" className={cn("flex shrink-0 items-center gap-2", className)} {...props} />
}

export function ItemContent({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="item-content" className={cn("flex min-w-0 flex-1 flex-col gap-1", className)} {...props} />
}

export function ItemTitle({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="item-title" className={cn("font-medium text-foreground", className)} {...props} />
}

export function ItemDescription({className, ...props}: HTMLAttributes<HTMLParagraphElement>) {
  return <p data-slot="item-description" className={cn("text-[11px] text-muted-foreground", className)} {...props} />
}

export function ItemActions({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="item-actions" className={cn("flex shrink-0 items-center gap-2", className)} {...props} />
}
