import {ChevronRight, Ellipsis} from "lucide-react"
import {Slot} from "radix-ui"
import type {ComponentProps, ReactNode} from "react"
import {cn} from "../../lib/utils.ts"

export function Breadcrumb({...props}: ComponentProps<"nav">) {
  return <nav aria-label="breadcrumb" data-slot="breadcrumb" {...props} />
}

export function BreadcrumbList({className, ...props}: ComponentProps<"ol">) {
  return (
    <ol
      data-slot="breadcrumb-list"
      className={cn("flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground sm:gap-2", className)}
      {...props}
    />
  )
}

export function BreadcrumbItem({className, ...props}: ComponentProps<"li">) {
  return <li data-slot="breadcrumb-item" className={cn("inline-flex items-center gap-1.5", className)} {...props} />
}

export function BreadcrumbLink({asChild, className, ...props}: ComponentProps<"a"> & {asChild?: boolean}) {
  const Comp = asChild ? Slot.Slot : "a"
  return (
    <Comp data-slot="breadcrumb-link" className={cn("transition-colors hover:text-foreground", className)} {...props} />
  )
}

export function BreadcrumbPage({className, ...props}: ComponentProps<"span">) {
  return (
    <span
      data-slot="breadcrumb-page"
      aria-current="page"
      className={cn("font-medium text-foreground", className)}
      {...props}
    />
  )
}

export function BreadcrumbSeparator({children, className, ...props}: ComponentProps<"li"> & {children?: ReactNode}) {
  return (
    <li
      data-slot="breadcrumb-separator"
      role="presentation"
      aria-hidden="true"
      className={cn("[&>svg]:size-3.5", className)}
      {...props}
    >
      {children ?? <ChevronRight />}
    </li>
  )
}

export function BreadcrumbEllipsis({className, ...props}: ComponentProps<"span">) {
  return (
    <span
      data-slot="breadcrumb-ellipsis"
      role="presentation"
      aria-hidden="true"
      className={cn("flex size-9 items-center justify-center", className)}
      {...props}
    >
      <Ellipsis className="size-4" />
    </span>
  )
}
