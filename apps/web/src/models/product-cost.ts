import { Data } from "effect"
import type {
	ProductCostBreakdown as ProductCostBreakdownDto,
	ProductCostBreakdownMadeOfItem,
} from "@/services/api/_generated/spooled"

export type CostPartKind = ProductCostBreakdownMadeOfItem["kind"]

export interface CostPart {
	readonly kind: CostPartKind
	readonly name: string
	readonly grams: number | undefined
	readonly quantity: number | undefined
	readonly costYen: number
}

const partOf = (dto: ProductCostBreakdownMadeOfItem): CostPart => ({
	kind: dto.kind,
	name: dto.name,
	grams: typeof dto.grams === "number" ? dto.grams : undefined,
	quantity: dto.quantity ?? undefined,
	costYen: dto.costYen,
})

// What one finished item of a product costs: madeOf is the printing, boughtWith the parts and packaging bought for it.
export class ProductCostBreakdown extends Data.Class<{
	readonly itemsProduced: number
	readonly unitCostYen: number | undefined
	readonly madeOf: ReadonlyArray<CostPart>
	readonly boughtWith: ReadonlyArray<CostPart>
}> {
	static fromApi(dto: ProductCostBreakdownDto): ProductCostBreakdown {
		return new ProductCostBreakdown({
			itemsProduced: dto.itemsProduced,
			unitCostYen: dto.unitCostYen ?? undefined,
			madeOf: dto.madeOf.map(partOf),
			boughtWith: dto.boughtWith.map(partOf),
		})
	}
}
