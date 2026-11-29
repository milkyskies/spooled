import { Link } from "@tanstack/react-router"

const laterScreens = ["Day strip", "Shelf", "Money"] as const

const itemClass =
	"flex min-h-11 items-center px-3 font-heading text-lg font-semibold uppercase tracking-wide"

export function AppNav() {
	return (
		<nav aria-label="Screens" className="-mx-3 flex overflow-x-auto">
			<Link
				to="/"
				className={`${itemClass} border-b-[3px] border-transparent text-muted-foreground hover:text-foreground`}
				activeProps={{ className: "border-foreground! text-foreground!" }}
			>
				Now
			</Link>
			{laterScreens.map((screen) => (
				<span
					key={screen}
					aria-disabled="true"
					title="Not built yet"
					className={`${itemClass} cursor-not-allowed whitespace-nowrap border-b-[3px] border-transparent text-muted-foreground/50`}
				>
					{screen}
				</span>
			))}
		</nav>
	)
}
