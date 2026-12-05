import { queryOptions } from "@tanstack/react-query"
import { ShoppingItem } from "@/models/shopping-item"
import { shoppingListShoppingList } from "@/services/api/_generated/spooled"
import { shoppingKeys } from "./shopping-keys"

export const getNeededShoppingQueryOptions = () =>
	queryOptions({
		queryKey: shoppingKeys.needed(),
		queryFn: async () => {
			const body = await shoppingListShoppingList({ show: "needed" })

			return body.map(ShoppingItem.fromApi)
		},
	})

export const getRecentShoppingQueryOptions = () =>
	queryOptions({
		queryKey: shoppingKeys.recent(),
		queryFn: async () => {
			const body = await shoppingListShoppingList({ show: "recent" })

			return body.map(ShoppingItem.fromApi)
		},
	})
