import { Data } from "effect"
import type {
	DesignCostsEncoded,
	DesignCostsEncodedAllPlatesOnce,
	DesignCostsEncodedProductsItem,
	DesignCostsEncodedProductsItemListingsItem,
} from "@/services/api/_generated/spooled"

export type EstimateGap = DesignCostsEncodedAllPlatesOnce["gaps"][number]

export type ListingGap = DesignCostsEncodedProductsItemListingsItem["gaps"][number]

export type ListingPlatform = DesignCostsEncodedProductsItemListingsItem["platformKey"]

export type ListingStatus = DesignCostsEncodedProductsItemListingsItem["status"]

export type PrintPurpose = DesignCostsEncoded["spentByPurpose"][number]["purpose"]

export class CostEstimate extends Data.Class<{
	readonly costYen: number | undefined
	readonly gaps: ReadonlyArray<EstimateGap>
	readonly neverBought: ReadonlyArray<string>
	readonly electricityIncluded: boolean
}> {
	static fromApi(dto: DesignCostsEncodedAllPlatesOnce): CostEstimate {
		return new CostEstimate({
			costYen: dto.costYen ?? undefined,
			gaps: dto.gaps,
			neverBought: dto.neverBought,
			electricityIncluded: dto.electricityIncluded,
		})
	}
}

export class ListingCost extends Data.Class<{
	readonly listingId: string
	readonly platformKey: ListingPlatform
	readonly status: ListingStatus
	readonly priceYen: number
	readonly feeYen: number | undefined
	readonly packagingYen: number | undefined
	readonly unitCostYen: number | undefined
	readonly unitCostBasis: "actual" | "estimate" | undefined
	readonly leftYen: number | undefined
	readonly gaps: ReadonlyArray<ListingGap>
}> {
	static fromApi(dto: DesignCostsEncodedProductsItemListingsItem): ListingCost {
		return new ListingCost({
			listingId: dto.listingId,
			platformKey: dto.platformKey,
			status: dto.status,
			priceYen: dto.priceYen,
			feeYen: dto.feeYen ?? undefined,
			packagingYen: dto.packagingYen ?? undefined,
			unitCostYen: dto.unitCostYen ?? undefined,
			unitCostBasis: dto.unitCostBasis ?? undefined,
			leftYen: dto.leftYen ?? undefined,
			gaps: dto.gaps,
		})
	}
}

export class ProductCosts extends Data.Class<{
	readonly productId: string
	readonly sku: string
	readonly name: string
	readonly active: boolean
	readonly stock: number
	readonly estimatedUnitCost: CostEstimate
	readonly itemsProduced: number
	readonly actualUnitCostYen: number | undefined
	readonly listings: ReadonlyArray<ListingCost>
}> {
	static fromApi(dto: DesignCostsEncodedProductsItem): ProductCosts {
		return new ProductCosts({
			productId: dto.productId,
			sku: dto.sku,
			name: dto.name,
			active: dto.status === "active",
			stock: dto.stock,
			estimatedUnitCost: CostEstimate.fromApi(dto.estimatedUnitCost),
			itemsProduced: dto.itemsProduced,
			actualUnitCostYen: dto.actualUnitCostYen ?? undefined,
			listings: dto.listings.map(ListingCost.fromApi),
		})
	}
}

export interface PurposeSpend {
	readonly purpose: PrintPurpose
	readonly printCount: number
	readonly spentYen: number | undefined
}

export class DesignCosts extends Data.Class<{
	readonly designSlug: string
	readonly plates: ReadonlyArray<{ readonly plateId: string; readonly estimate: CostEstimate }>
	readonly allPlatesOnce: CostEstimate
	readonly products: ReadonlyArray<ProductCosts>
	readonly printCount: number
	readonly spentYen: number | undefined
	readonly spentByPurpose: ReadonlyArray<PurposeSpend>
	readonly printsMissingRecords: number
}> {
	static fromApi(dto: DesignCostsEncoded): DesignCosts {
		return new DesignCosts({
			designSlug: dto.designSlug,
			plates: dto.plates.map((plate) => ({
				plateId: plate.plateId,
				estimate: CostEstimate.fromApi(plate.estimate),
			})),
			allPlatesOnce: CostEstimate.fromApi(dto.allPlatesOnce),
			products: dto.products.map(ProductCosts.fromApi),
			printCount: dto.printCount,
			spentYen: dto.spentYen ?? undefined,
			spentByPurpose: dto.spentByPurpose.map((spend) => ({
				purpose: spend.purpose,
				printCount: spend.printCount,
				spentYen: spend.spentYen ?? undefined,
			})),
			printsMissingRecords: dto.printsMissingRecords,
		})
	}

	get activeProducts(): ReadonlyArray<ProductCosts> {
		return this.products.filter((product) => product.active)
	}
}
