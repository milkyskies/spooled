import type { PrintJobOutput, PrintPurpose } from "../models/print-job"
import type { ProductId } from "../models/product"
import type { StockMovement } from "../models/stock"

type Stocking = {
	readonly purpose: PrintPurpose
	readonly outputs: ReadonlyArray<Pick<PrintJobOutput, "productId" | "quantity">>
}

// Only a stock job puts its items into stock. The outputs of any other job stay on the job.
export const stockedOutputs = (job: Stocking): Stocking["outputs"] =>
	job.purpose === "stock" ? job.outputs : []

// The movements that bring a job's net printed stock to what its purpose calls for, one for each product that is off.
export const stockCorrections = (
	job: Stocking,
	printed: ReadonlyArray<Pick<StockMovement, "productId" | "quantity">>,
): ReadonlyArray<{ readonly productId: ProductId; readonly quantity: number }> => {
	const missing = new Map<ProductId, number>()
	const add = (productId: ProductId, quantity: number) =>
		missing.set(productId, (missing.get(productId) ?? 0) + quantity)

	for (const output of stockedOutputs(job)) {
		add(output.productId, output.quantity)
	}

	for (const movement of printed) {
		add(movement.productId, -movement.quantity)
	}

	return Array.from(missing, ([productId, quantity]) => ({ productId, quantity })).filter(
		(correction) => correction.quantity !== 0,
	)
}
