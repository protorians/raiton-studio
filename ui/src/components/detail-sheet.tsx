import type {ReactNode} from "react"
import {cn} from "../lib/utils.ts"
import {Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle} from "./ui/index.ts"

export interface DetailSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}

/**
 * A responsive right-hand sheet used for list and table details.
 * It takes the full viewport on small screens and shrinks to its content on larger screens,
 * capped so wide payloads remain readable.
 */
export function DetailSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  className,
  bodyClassName,
}: DetailSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} modal={false}>
      <SheetContent
        side="right"
        data-detail-sheet="true"
        className={cn(
          "inset-y-0 right-0 flex h-full w-full max-w-full flex-col gap-0 border-l border-border bg-card p-0 text-card-foreground shadow-2xl",
          "sm:w-fit sm:min-w-[24rem] sm:max-w-[min(60rem,calc(100vw-2rem))]",
          "lg:min-w-[28rem] lg:max-w-[min(64rem,calc(100vw-4rem))]",
          className,
        )}
      >
        <SheetHeader className="flex shrink-0 flex-row items-start justify-between gap-3 border-b border-border px-5 py-4 pr-12">
          <div className="min-w-0 flex-1 space-y-1">
            <SheetTitle className="truncate text-sm font-semibold text-foreground">{title}</SheetTitle>
            {description ? <SheetDescription className="truncate">{description}</SheetDescription> : null}
          </div>
        </SheetHeader>
        <div className={cn("min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-5 py-4", bodyClassName)}>
          {children}
        </div>
      </SheetContent>
    </Sheet>
  )
}
