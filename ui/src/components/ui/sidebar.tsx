import {PanelLeft} from "lucide-react"
import {Slot} from "radix-ui"
import {createContext, type HTMLAttributes, type ReactNode, useContext, useEffect, useState} from "react"
import {cn} from "../../lib/utils.ts"

interface SidebarContextValue {
  open: boolean
  setOpen: (open: boolean) => void
  toggle: () => void
  mobileOpen: boolean
  setMobileOpen: (open: boolean) => void
}

const SidebarContext = createContext<SidebarContextValue | null>(null)

export function SidebarProvider({children, defaultOpen = true}: {children: ReactNode; defaultOpen?: boolean}) {
  const [open, setOpen] = useState(defaultOpen)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "b" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setOpen((current) => !current)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [])

  return (
    <SidebarContext.Provider
      value={{
        open,
        setOpen,
        toggle: () => setOpen((current) => !current),
        mobileOpen,
        setMobileOpen,
      }}
    >
      {children}
    </SidebarContext.Provider>
  )
}

export function useSidebar(): SidebarContextValue {
  const context = useContext(SidebarContext)
  if (!context) throw new Error("useSidebar must be used within SidebarProvider")
  return context
}

export function Sidebar({className, children, ...props}: HTMLAttributes<HTMLElement>) {
  const {open} = useSidebar()
  return (
    <aside
      data-slot="sidebar"
      data-state={open ? "expanded" : "collapsed"}
      className={cn(
        "flex h-svh w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground",
        !open && "hidden",
        className,
      )}
      {...props}
    >
      {children}
    </aside>
  )
}

export function SidebarHeader({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="sidebar-header" className={cn("flex flex-col gap-2 p-4", className)} {...props} />
}

export function SidebarContent({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-content"
      className={cn("flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 py-2", className)}
      {...props}
    />
  )
}

export function SidebarFooter({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-footer"
      className={cn("mt-auto flex flex-col gap-2 border-t border-sidebar-border p-3", className)}
      {...props}
    />
  )
}

export function SidebarGroup({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="sidebar-group" className={cn("flex flex-col gap-1 py-1", className)} {...props} />
}

export function SidebarGroupLabel({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-group-label"
      className={cn(
        "px-2 py-1.5 text-[10px] font-medium uppercase tracking-[0.16em] text-sidebar-foreground/55",
        className,
      )}
      {...props}
    />
  )
}

export function SidebarGroupContent({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return <div data-slot="sidebar-group-content" className={cn("flex flex-col gap-0.5", className)} {...props} />
}

export function SidebarMenu({className, ...props}: HTMLAttributes<HTMLUListElement>) {
  return <ul data-slot="sidebar-menu" className={cn("flex flex-col gap-0.5", className)} {...props} />
}

export function SidebarMenuItem({className, ...props}: HTMLAttributes<HTMLLIElement>) {
  return <li data-slot="sidebar-menu-item" className={cn("relative", className)} {...props} />
}

export function SidebarMenuButton({
  className,
  isActive = false,
  asChild = false,
  ...props
}: HTMLAttributes<HTMLButtonElement> & {isActive?: boolean; asChild?: boolean}) {
  const Comp = asChild ? Slot.Slot : "button"
  return (
    <Comp
      type={asChild ? undefined : "button"}
      data-slot="sidebar-menu-button"
      data-active={isActive ? "true" : "false"}
      className={cn(
        "flex h-9 w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 text-left text-xs font-medium text-sidebar-foreground/70 outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring/40 disabled:pointer-events-none disabled:opacity-50 data-[active=true]:bg-sidebar-accent data-[active=true]:text-sidebar-primary [&_svg]:size-4 [&_svg]:shrink-0",
        isActive && "is-active",
        className,
      )}
      {...props}
    />
  )
}

export function SidebarMenuSub({className, ...props}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="sidebar-menu-sub"
      className={cn("ml-4 mt-0.5 flex flex-col gap-0.5 border-l border-sidebar-border pl-2.5", className)}
      {...props}
    />
  )
}

export function SidebarMenuSubButton({
  className,
  isActive = false,
  ...props
}: HTMLAttributes<HTMLButtonElement> & {isActive?: boolean}) {
  return (
    <button
      type="button"
      data-slot="sidebar-menu-sub-button"
      data-active={isActive ? "true" : "false"}
      className={cn(
        "flex h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 text-left text-xs text-sidebar-foreground/65 outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring/40 data-[active=true]:bg-sidebar-accent data-[active=true]:font-medium data-[active=true]:text-sidebar-primary",
        isActive && "is-active",
        className,
      )}
      {...props}
    />
  )
}

export function SidebarTrigger({className, ...props}: HTMLAttributes<HTMLButtonElement>) {
  const {toggle} = useSidebar()
  return (
    <button
      type="button"
      aria-label="Toggle sidebar"
      data-slot="sidebar-trigger"
      onClick={toggle}
      className={cn(
        "inline-flex size-9 cursor-pointer items-center justify-center rounded-md border border-border text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40",
        className,
      )}
      {...props}
    >
      <PanelLeft className="size-4" aria-hidden="true" />
    </button>
  )
}
