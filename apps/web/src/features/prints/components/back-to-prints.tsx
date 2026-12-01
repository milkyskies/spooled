import { Link, useLocation, useRouter } from "@tanstack/react-router"
import { ChevronLeft } from "lucide-react"
import type { PrintsSearch } from "@/features/prints/prints-search"

declare module "@tanstack/react-router" {
	interface HistoryState {
		// The address the Prints screen had when it opened this print.
		fromPrints?: PrintsSearch
	}
}

export function BackToPrints() {
	const router = useRouter()
	const fromPrints = useLocation({ select: (location) => location.state.fromPrints })

	return (
		<Link
			to="/prints"
			search={fromPrints ?? {}}
			className="-ml-1 flex min-h-11 w-fit items-center gap-1 pr-2 text-sm font-medium hover:underline"
			onClick={(event) => {
				if (!fromPrints || event.metaKey || event.ctrlKey || event.shiftKey) return

				// Going back, unlike a new visit, returns to the same place in the list.
				event.preventDefault()
				router.history.back()
			}}
		>
			<ChevronLeft aria-hidden className="size-5" />
			All prints
		</Link>
	)
}
