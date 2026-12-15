import {X} from "lucide-react"
import {Dialog as SheetPrimitive} from "radix-ui"
import type {ComponentProps} from "react"
import {cn} from "../../lib/utils.ts"

export const Sheet = SheetPrimitive.Root
export const SheetTrigger = SheetPrimitive.Trigger
export const SheetClose = SheetPrimitive.Close
export const SheetPortal = SheetPrimitive.Portal

export function SheetOverlay({className, ...props}: ComponentProps<typeof SheetPrimitive.Overlay>) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn("fixed inset-0 z-50 bg-black/65", className)}
      {...props}
    />
  )
}

export function SheetContent({
  className,
  children,
  side = "left",
  showCloseButton = true,
  ...props
}: ComponentProps<typeof SheetPrimitive.Content> & {
  side?: "top" | "right" | "bottom" | "left"
  showCloseButton?: boolean
}) {
  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          "fixed z-50 flex flex-col gap-3 bg-sidebar text-sidebar-foreground",
          side === "left" && "inset-y-0 left-0 h-full w-72 border-r border-sidebar-border",
          side === "right" && "inset-y-0 right-0 h-full w-80 border-l border-sidebar-border",
          side === "top" && "inset-x-0 top-0 h-auto border-b border-sidebar-border",
          side === "bottom" && "inset-x-0 bottom-0 h-auto border-t border-sidebar-border",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton ? (
          <SheetPrimitive.Close
            aria-label="Close"
            className="absolute right-3 top-3 inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="size-4" />
          </SheetPrimitive.Close>
        ) : null}
      </SheetPrimitive.Content>
    </SheetPortal>
  )
}

export function SheetHeader({className, ...props}: ComponentProps<"div">) {
  return <div data-slot="sheet-header" className={cn("flex flex-col gap-1 p-4", className)} {...props} />
}

export function SheetFooter({className, ...props}: ComponentProps<"div">) {
  return <div data-slot="sheet-footer" className={cn("mt-auto flex flex-col gap-2 p-4", className)} {...props} />
}

export function SheetTitle({className, ...props}: ComponentProps<typeof SheetPrimitive.Title>) {
  return <SheetPrimitive.Title data-slot="sheet-title" className={cn("text-sm font-semibold", className)} {...props} />
}

export function SheetDescription({className, ...props}: ComponentProps<typeof SheetPrimitive.Description>) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-xs text-muted-foreground", className)}
      {...props}
    />
  )
}
