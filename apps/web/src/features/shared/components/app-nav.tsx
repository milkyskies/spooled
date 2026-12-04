import { Link, useLocation } from "@tanstack/react-router"
import { useEffect, useRef } from "react"

const screens = [
	{ to: "/", label: "Now" },
	{ to: "/printer", label: "Printer" },
	{ to: "/day", label: "Day strip" },
	{ to: "/prints", label: "Prints" },
	{ to: "/shelf", label: "Shelf" },
	{ to: "/designs", label: "Designs" },
	{ to: "/listings", label: "Listings" },
	{ to: "/tasks", label: "Tasks" },
	{ to: "/money", label: "Money" },
	{ to: "/tools", label: "Tools" },
	{ to: "/settings", label: "Settings" },
] as const

export function AppNav() {
	const nav = useRef<HTMLElement>(null)
	const pathname = useLocation({ select: (location) => location.pathname })

	// The tabs are wider than a phone, so the open screen's tab could stand out of sight.
	useEffect(() => {
		if (!pathname) return

		nav.current
			?.querySelector("[aria-current=page]")
			?.scrollIntoView({ block: "nearest", inline: "nearest" })
	}, [pathname])

	return (
		<nav
			ref={nav}
			aria-label="Screens"
			className="order-3 -mx-3 flex w-full overflow-x-auto sm:order-2 sm:w-auto"
		>
			{screens.map((screen) => (
				<Link
					key={screen.to}
					to={screen.to}
					className="flex min-h-11 items-center whitespace-nowrap border-b-2 border-transparent -outline-offset-2 px-3 text-sm font-medium text-muted-foreground hover:text-foreground"
					activeProps={{ className: "border-accent! text-foreground!" }}
				>
					{screen.label}
				</Link>
			))}
		</nav>
	)
}
