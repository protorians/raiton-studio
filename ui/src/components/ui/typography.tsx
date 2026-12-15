import type {HTMLAttributes} from "react"
import {cn} from "../../lib/utils.ts"

export function TypographyH1({className, ...props}: HTMLAttributes<HTMLHeadingElement>) {
  return <h1 className={cn("text-2xl font-semibold tracking-tight text-foreground", className)} {...props} />
}

export function TypographyH2({className, ...props}: HTMLAttributes<HTMLHeadingElement>) {
  return <h2 className={cn("text-lg font-semibold tracking-tight text-foreground", className)} {...props} />
}

export function TypographyH3({className, ...props}: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("text-sm font-semibold tracking-tight text-foreground", className)} {...props} />
}

export function TypographyP({className, ...props}: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-xs leading-relaxed text-muted-foreground", className)} {...props} />
}

export function TypographyMuted({className, ...props}: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-[11px] text-muted-foreground", className)} {...props} />
}

export function TypographyCode({className, ...props}: HTMLAttributes<HTMLElement>) {
  return (
    <code
      className={cn("rounded bg-secondary px-1.5 py-0.5 font-mono text-[11px] text-foreground", className)}
      {...props}
    />
  )
}
