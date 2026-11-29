import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createPackagingItem } from "../../application/use-case/create-packaging-item"
import { listPackagingItems } from "../../application/use-case/list-packaging-items"
import { setProductPackaging } from "../../application/use-case/set-product-packaging"
import { Api } from "./api"

export const PackagingHandlersLive = HttpApiBuilder.group(Api, "packaging", (handlers) =>
	handlers
		.handle("listPackagingItems", () => listPackagingItems({}).pipe(Effect.orDie))
		.handle("createPackagingItem", ({ payload }) =>
			createPackagingItem(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("setProductPackaging", ({ params, payload }) =>
			setProductPackaging({ ...params, ...payload }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
