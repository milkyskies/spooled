import { Link, useLocation } from "@tanstack/react-router"
import { useEffect, useRef } from "react"

const screens = [
	{ to: "/", label: "Now" },
	{ to: "/day", label: "Day strip" },
	{ to: "/shelf", label: "Shelf" },
	{ to: "/designs", label: "Designs" },
	{ to: "/listings", label: "Listings" },
	{ to: "/tasks", label: "Tasks" },
	{ to: "/money", label: "Money" },
	{ to: "/tools", label: "Tools" },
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
					className="flex min-h-11 items-center whitespace-nowrap border-b-[3px] border-transparent px-3 font-heading text-lg font-semibold uppercase tracking-wide text-muted-foreground hover:text-foreground"
					activeProps={{ className: "border-foreground! text-foreground!" }}
				>
					{screen.label}
				</Link>
			))}
		</nav>
	)
}
