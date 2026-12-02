import { Effect } from "effect"
import type { PlateRecord } from "../../domain/models/plate"
import { PlateSetQuantityMismatch } from "../../domain/models/plate-set-quantity-mismatch"
import { plateSet } from "../../domain/services/plate-set"
import { getProductBySku } from "./get-product-by-sku"
import type { PlateOutputLine } from "./plate-inputs"

// Every plate of one way of a product lists the same quantity, so the lines are held to what the other plates already list.
export const resolvePlateOutputs = (
	lines: ReadonlyArray<PlateOutputLine>,
	otherPlates: ReadonlyArray<PlateRecord>,
) =>
	Effect.forEach(lines, ({ productSku, quantity, way = 1 }) =>
		Effect.gen(function* () {
			const product = yield* getProductBySku(productSku)
			const [sibling] = plateSet(otherPlates, product.id, way)
			const listed = sibling?.outputs.find((output) => output.productId === product.id)

			if (sibling !== undefined && listed !== undefined && listed.quantity !== quantity) {
				return yield* new PlateSetQuantityMismatch({
					sku: productSku,
					quantity,
					plateName: sibling.name,
					plateQuantity: listed.quantity,
				})
			}

			return { productId: product.id, quantity, way }
		}),
	).pipe(Effect.withSpan("resolvePlateOutputs"))
