import { DateTime, Effect } from "effect"
import type { DbError } from "../../domain/repositories/db-error"
import { ListingRepository } from "../../domain/repositories/listing-repository"
import { PackagingRepository } from "../../domain/repositories/packaging-repository"
import { PlateRepository } from "../../domain/repositories/plate-repository"
import { PlatformRepository } from "../../domain/repositories/platform-repository"
import { PrintJobRepository } from "../../domain/repositories/print-job-repository"
import { ProductRepository } from "../../domain/repositories/product-repository"
import type { SettingRepository } from "../../domain/repositories/setting-repository"
import { SpoolRepository } from "../../domain/repositories/spool-repository"
import { StockRepository } from "../../domain/repositories/stock-repository"
import type { DesignCostBooks } from "../../domain/services/design-costs"
import { japanDate } from "../../domain/services/japan-date"
import { getSettings } from "./get-settings"

export type DesignCostRepositories =
	| PlateRepository
	| ProductRepository
	| PrintJobRepository
	| SpoolRepository
	| StockRepository
	| ListingRepository
	| PackagingRepository
	| PlatformRepository
	| SettingRepository

// Reads every record once, whether one design is priced or all of them.
export const readDesignCostBooks: Effect.Effect<DesignCostBooks, DbError, DesignCostRepositories> =
	Effect.gen(function* () {
		const plates = yield* PlateRepository
		const products = yield* ProductRepository
		const printJobs = yield* PrintJobRepository
		const spools = yield* SpoolRepository
		const stock = yield* StockRepository
		const listings = yield* ListingRepository
		const packaging = yield* PackagingRepository
		const platforms = yield* PlatformRepository

		return {
			plates: yield* plates.findAll({}),
			products: yield* products.findAll({}),
			jobs: yield* printJobs.findAll({}),
			spools: yield* spools.findAll({}),
			stock: yield* stock.findStock({}),
			listings: yield* listings.findAll({}),
			packaging: yield* packaging.findLines({}),
			fees: yield* platforms.findFees(),
			settings: yield* getSettings({}),
			today: japanDate(DateTime.toDateUtc(yield* DateTime.now)),
		}
	}).pipe(Effect.withSpan("readDesignCostBooks"))
