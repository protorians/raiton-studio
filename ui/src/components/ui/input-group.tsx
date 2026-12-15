import type {HTMLAttributes, ReactNode} from "react"
import {cn} from "../../lib/utils.ts"
import {Input} from "./input.tsx"

export function InputGroup({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="input-group"
      className={cn(
        "relative flex h-9 w-full items-center rounded-md border border-border bg-input transition-colors focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/25",
        className,
      )}
      {...props}
    />
  )
}

export function InputGroupAddon({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="input-group-addon"
      className={cn("flex items-center justify-center pl-2.5 text-muted-foreground [&_svg]:size-3.5", className)}
      {...props}
    />
  )
}

export function InputGroupInput({className, ...props}: React.ComponentProps<typeof Input>) {
  return (
    <Input
      data-slot="input-group-input"
      className={cn(
        "h-full flex-1 border-0 bg-transparent px-2.5 shadow-none focus-visible:ring-0 focus-visible:ring-offset-0",
        className,
      )}
      {...props}
    />
  )
}

export function InputGroupText({
  children,
  className,
  ...props
}: HTMLAttributes<HTMLSpanElement> & {children: ReactNode}) {
  return (
    <span className={cn("px-2 text-[11px] text-muted-foreground", className)} {...props}>
      {children}
    </span>
  )
}
