import { Link } from "@tanstack/react-router"
import {
	Archive,
	Gauge,
	History,
	JapaneseYen,
	ListTodo,
	type LucideIcon,
	Package,
	Printer,
	ReceiptText,
	Settings,
	Shapes,
	ShoppingCart,
	Store,
	Wrench,
} from "lucide-react"
import { cn } from "@/lib/utils"

interface Screen {
	readonly to: string
	readonly label: string
	readonly icon: LucideIcon
}

interface ScreenGroup {
	readonly label: string
	readonly screens: ReadonlyArray<Screen>
}

const groups: ReadonlyArray<ScreenGroup> = [
	{
		label: "Workshop",
		screens: [
			{ to: "/", label: "Now", icon: Gauge },
			{ to: "/printer", label: "Printer", icon: Printer },
			{ to: "/prints", label: "Prints", icon: History },
		],
	},
	{
		label: "Stock",
		screens: [
			{ to: "/shelf", label: "Shelf", icon: Archive },
			{ to: "/tools", label: "Tools", icon: Wrench },
			{ to: "/shopping", label: "Shopping", icon: ShoppingCart },
		],
	},
	{
		label: "Shop",
		screens: [
			{ to: "/designs", label: "Designs", icon: Shapes },
			{ to: "/products", label: "Products", icon: Package },
			{ to: "/listings", label: "Listings", icon: Store },
			{ to: "/orders", label: "Orders", icon: ReceiptText },
			{ to: "/money", label: "Money", icon: JapaneseYen },
		],
	},
]

const footScreens: ReadonlyArray<Screen> = [
	{ to: "/tasks", label: "Tasks", icon: ListTodo },
	{ to: "/settings", label: "Settings", icon: Settings },
]

interface ScreenLinkProps {
	screen: Screen
	onNavigate: (() => void) | undefined
}

function ScreenLink(props: ScreenLinkProps) {
	const Icon = props.screen.icon

	return (
		<li>
			<Link
				to={props.screen.to}
				onClick={props.onNavigate}
				className="flex min-h-11 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground lg:min-h-8"
				activeProps={{ className: "bg-selected! text-selected-foreground!" }}
				activeOptions={{ exact: props.screen.to === "/" }}
			>
				<Icon aria-hidden className="size-4 shrink-0" />
				{props.screen.label}
			</Link>
		</li>
	)
}

interface AppNavProps {
	// Closes the phone menu once a screen is chosen.
	onNavigate?: () => void
	className?: string
}

export function AppNav(props: AppNavProps) {
	return (
		<nav aria-label="Screens" className={cn("flex flex-1 flex-col gap-5", props.className)}>
			{groups.map((group) => (
				<section key={group.label} aria-label={group.label} className="flex flex-col gap-0.5">
					<h2 className="px-2.5 pb-1 text-xs text-muted-foreground">{group.label}</h2>
					<ul className="flex flex-col gap-0.5">
						{group.screens.map((screen) => (
							<ScreenLink key={screen.to} screen={screen} onNavigate={props.onNavigate} />
						))}
					</ul>
				</section>
			))}
			<ul className="mt-auto flex flex-col gap-0.5">
				{footScreens.map((screen) => (
					<ScreenLink key={screen.to} screen={screen} onNavigate={props.onNavigate} />
				))}
			</ul>
		</nav>
	)
}
