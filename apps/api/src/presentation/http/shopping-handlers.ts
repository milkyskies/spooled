import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { addShoppingItem } from "../../application/use-case/add-shopping-item"
import { dropShoppingItem } from "../../application/use-case/drop-shopping-item"
import { listShoppingList } from "../../application/use-case/list-shopping-list"
import { markShoppingItemBought } from "../../application/use-case/mark-shopping-item-bought"
import { updateShoppingItem } from "../../application/use-case/update-shopping-item"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const ShoppingHandlersLive = HttpApiBuilder.group(Api, "shopping", (handlers) =>
	handlers
		.handle("listShoppingList", ({ query }) =>
			listShoppingList(query).pipe(Effect.mapError(httpFailure)),
		)
		.handle("addShoppingItem", ({ payload }) =>
			addShoppingItem(payload).pipe(Effect.mapError(httpFailure)),
		)
		.handle("updateShoppingItem", ({ params, payload }) =>
			updateShoppingItem({ ...payload, ...params }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("markShoppingItemBought", ({ params, payload }) =>
			markShoppingItemBought({ ...payload, ...params }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("dropShoppingItem", ({ params }) =>
			dropShoppingItem(params).pipe(Effect.mapError(httpFailure)),
		),
)
