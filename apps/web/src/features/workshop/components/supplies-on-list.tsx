import { useSuspenseQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ShoppingCart } from "lucide-react"
import { getNeededShoppingQueryOptions } from "@/services/api/shopping/get-shopping-list-query-options"

const suppliesWording = (count: number) =>
	count === 1 ? "1 supply on the shopping list" : `${count} supplies on the shopping list`

// A supply that goes low or out is bought from the one shopping list, so Tools only points there.
export function SuppliesOnList() {
	const needed = useSuspenseQuery(getNeededShoppingQueryOptions())
	const count = needed.data.filter((item) => item.workshopItemId !== undefined).length

	if (count === 0) return null

	return (
		<Link
			to="/shopping"
			className="flex min-h-11 items-center gap-2 self-start text-sm font-medium underline-offset-2 hover:underline lg:min-h-8"
		>
			<ShoppingCart aria-hidden className="size-4" />
			{suppliesWording(count)}
		</Link>
	)
}
