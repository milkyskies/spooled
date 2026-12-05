import { Data } from "effect"
import type { ProductEncoded } from "@/services/api/_generated/spooled"

export type ProductStatus = ProductEncoded["status"]

export class Product extends Data.Class<{
	readonly id: string
	readonly designId: string
	readonly sku: string
	readonly name: string
	readonly variant: string | undefined
	readonly status: ProductStatus
	readonly stockTarget: number | undefined
}> {
	static fromApi(dto: ProductEncoded): Product {
		return new Product({
			id: dto.id,
			designId: dto.designId,
			sku: dto.sku,
			name: dto.name,
			variant: dto.variant ?? undefined,
			status: dto.status,
			stockTarget: dto.stockTarget ?? undefined,
		})
	}

	get title(): string {
		return this.variant ? `${this.name} · ${this.variant}` : this.name
	}
}
