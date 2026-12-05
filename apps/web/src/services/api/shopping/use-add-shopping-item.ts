import { createMutationHook } from "@/lib/query/create-mutation-hook"
import { ShoppingItem } from "@/models/shopping-item"
import {
	type ShoppingAddShoppingItemBody,
	shoppingAddShoppingItem,
} from "@/services/api/_generated/spooled"
import { shoppingKeys } from "./shopping-keys"

export const useAddShoppingItem = createMutationHook<ShoppingItem, ShoppingAddShoppingItemBody>({
	mutationFn: async (body) => ShoppingItem.fromApi(await shoppingAddShoppingItem(body)),
	invalidateKeys: () => [shoppingKeys.all],
})
