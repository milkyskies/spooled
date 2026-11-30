import { Link } from "@tanstack/react-router"

const screens = [
	{ to: "/", label: "Now" },
	{ to: "/day", label: "Day strip" },
	{ to: "/shelf", label: "Shelf" },
	{ to: "/designs", label: "Designs" },
	{ to: "/tasks", label: "Tasks" },
	{ to: "/money", label: "Money" },
	{ to: "/tools", label: "Tools" },
] as const

export function AppNav() {
	return (
		<nav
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
