import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createProduct } from "../../application/use-case/create-product"
import { getProductCost } from "../../application/use-case/get-product-cost"
import { listProducts } from "../../application/use-case/list-products"
import { setStockTarget } from "../../application/use-case/set-stock-target"
import { updateProduct } from "../../application/use-case/update-product"
import { Api } from "./api"

export const ProductsHandlersLive = HttpApiBuilder.group(Api, "products", (handlers) =>
	handlers
		.handle("listProducts", ({ query }) =>
			listProducts(query).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("createProduct", ({ payload }) =>
			createProduct(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("updateProduct", ({ params, payload }) =>
			updateProduct({ ...params, ...payload }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("getProductCost", ({ params, query }) =>
			getProductCost({ ...params, ...query }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("setStockTarget", ({ params, payload }) =>
			setStockTarget({ ...params, ...payload }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
