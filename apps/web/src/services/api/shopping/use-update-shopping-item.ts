import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { ShoppingItem } from "@/models/shopping-item"
import {
	type ShoppingUpdateShoppingItemBody,
	shoppingUpdateShoppingItem,
} from "@/services/api/_generated/spooled"
import { shoppingKeys } from "./shopping-keys"

interface UpdateShoppingItemVariables {
	readonly id: string
	readonly changes: ShoppingUpdateShoppingItemBody
}

export const useUpdateShoppingItem = createMutationHook<ShoppingItem, UpdateShoppingItemVariables>({
	mutationFn: async (variables) =>
		ShoppingItem.fromApi(await shoppingUpdateShoppingItem(variables.id, variables.changes)),
	invalidateKeys: () => [shoppingKeys.all],
})
