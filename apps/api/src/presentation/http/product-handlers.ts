import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createProduct } from "../../application/use-case/create-product"
import { getProductCost } from "../../application/use-case/get-product-cost"
import { listProducts } from "../../application/use-case/list-products"
import { setStockTarget } from "../../application/use-case/set-stock-target"
import { updateProduct } from "../../application/use-case/update-product"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const ProductsHandlersLive = HttpApiBuilder.group(Api, "products", (handlers) =>
	handlers
		.handle("listProducts", ({ query }) => listProducts(query).pipe(Effect.mapError(httpFailure)))
		.handle("createProduct", ({ payload }) =>
			createProduct(payload).pipe(Effect.mapError(httpFailure)),
		)
		.handle("updateProduct", ({ params, payload }) =>
			updateProduct({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("getProductCost", ({ params, query }) =>
			getProductCost({ ...params, ...query }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("setStockTarget", ({ params, payload }) =>
			setStockTarget({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		),
)
