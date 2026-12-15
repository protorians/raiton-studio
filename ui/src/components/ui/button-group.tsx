import type {HTMLAttributes} from "react"
import {cn} from "../../lib/utils.ts"

export function ButtonGroup({className, ...props}: HTMLAttributes<HTMLFieldSetElement>) {
  return (
    <fieldset
      data-slot="button-group"
      className={cn("m-0 inline-flex min-w-0 items-center gap-1 border-0 p-0 [&>*]:shrink-0", className)}
      {...props}
    />
  )
}
