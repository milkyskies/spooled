import { Data } from "effect"
import type { ProductEncoded } from "@/services/api/_generated/spooled"

export class Product extends Data.Class<{
	readonly id: string
	readonly designId: string
	readonly sku: string
	readonly name: string
	readonly variant: string | undefined
}> {
	static fromApi(dto: ProductEncoded): Product {
		return new Product({
			id: dto.id,
			designId: dto.designId,
			sku: dto.sku,
			name: dto.name,
			variant: dto.variant ?? undefined,
		})
	}

	get title(): string {
		return this.variant ? `${this.name} · ${this.variant}` : this.name
	}
}
