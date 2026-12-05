import { createOptimisticMutationHook } from "@/lib/query/create-optimistic-mutation-hook"
import { ShoppingItem, type ShoppingItemState } from "@/models/shopping-item"
import {
	shoppingDropShoppingItem,
	shoppingMarkShoppingItemBought,
	shoppingUpdateShoppingItem,
} from "@/services/api/_generated/spooled"
import { workshopItemKeys } from "@/services/api/workshop-item/workshop-item-keys"
import { shoppingKeys } from "./shopping-keys"

interface SettleVariables {
	readonly item: ShoppingItem
	readonly to: ShoppingItemState
	readonly priceYen?: number
}

interface SavedLists {
	readonly needed: ReadonlyArray<ShoppingItem> | undefined
	readonly recent: ReadonlyArray<ShoppingItem> | undefined
}

const without = (items: ReadonlyArray<ShoppingItem> | undefined, id: string) =>
	items?.filter((item) => item.id !== id)

const send = (variables: SettleVariables) => {
	switch (variables.to) {
		case "bought":
			return shoppingMarkShoppingItemBought(
				variables.item.id,
				variables.priceYen === undefined ? {} : { priceYen: variables.priceYen },
			)
		case "dropped":
			return shoppingDropShoppingItem(variables.item.id)
		case "needed":
			return shoppingUpdateShoppingItem(variables.item.id, { state: "needed" })
		default: {
			const unreachable: never = variables.to

			return unreachable
		}
	}
}

// Moves one item between the needed list and the recent list at once, so a tap in the shop shows before the server answers.
export const useSettleShoppingItem = createOptimisticMutationHook<
	ShoppingItem,
	SettleVariables,
	unknown,
	SavedLists
>({
	mutationFn: async (variables) => ShoppingItem.fromApi(await send(variables)),
	optimistic: {
		cancelQueries: [shoppingKeys.needed(), shoppingKeys.recent()],
		getCacheData: (client) => ({
			needed: client.getQueryData<ReadonlyArray<ShoppingItem>>(shoppingKeys.needed()),
			recent: client.getQueryData<ReadonlyArray<ShoppingItem>>(shoppingKeys.recent()),
		}),
		updateCache: (client, variables, current) => {
			const moved = new ShoppingItem({
				...variables.item,
				state: variables.to,
				settledAt: variables.to === "needed" ? undefined : new Date(),
			})

			client.setQueryData<ReadonlyArray<ShoppingItem>>(shoppingKeys.needed(), (items) =>
				variables.to === "needed"
					? [...(without(items, moved.id) ?? []), moved]
					: without(items, moved.id),
			)
			client.setQueryData<ReadonlyArray<ShoppingItem>>(shoppingKeys.recent(), (items) =>
				variables.to === "needed"
					? without(items, moved.id)
					: [moved, ...(without(items, moved.id) ?? [])],
			)

			return current
		},
		rollbackCache: (client, saved) => {
			client.setQueryData(shoppingKeys.needed(), saved.needed)
			client.setQueryData(shoppingKeys.recent(), saved.recent)
		},
	},
	invalidateKeys: () => [shoppingKeys.all, workshopItemKeys.all],
})
