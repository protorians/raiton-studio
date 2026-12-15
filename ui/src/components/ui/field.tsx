import type {HTMLAttributes, LabelHTMLAttributes} from "react"
import {cn} from "../../lib/utils.ts"
import {Label} from "./label.tsx"
import {Separator} from "./separator.tsx"

export function FieldSet({className, ...props}: HTMLAttributes<HTMLFieldSetElement>) {
  return <fieldset data-slot="field-set" className={cn("flex flex-col gap-4", className)} {...props} />
}

export function FieldGroup({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="field-group" className={cn("flex flex-col gap-4", className)} {...props} />
}

export function Field({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="field" className={cn("flex flex-col gap-1.5", className)} {...props} />
}

export function FieldLabel({className, ...props}: LabelHTMLAttributes<HTMLLabelElement>) {
  return <Label data-slot="field-label" className={className} {...props} />
}

export function FieldDescription({className, ...props}: HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      data-slot="field-description"
      className={cn("text-[11px] leading-relaxed text-muted-foreground", className)}
      {...props}
    />
  )
}

export function FieldError({className, ...props}: HTMLAttributes<HTMLParagraphElement>) {
  return <p data-slot="field-error" role="alert" className={cn("text-xs text-destructive", className)} {...props} />
}

export function FieldSeparator({children, className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div data-slot="field-separator" className={cn("relative flex items-center gap-2 py-1", className)} {...props}>
      <Separator className="flex-1" />
      {children ? <span className="text-[11px] text-muted-foreground">{children}</span> : null}
      <Separator className="flex-1" />
    </div>
  )
}
