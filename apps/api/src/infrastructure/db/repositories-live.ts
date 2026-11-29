import { Layer } from "effect"
import { DesignRepositoryLive } from "./design-repository"
import { FilamentRepositoryLive } from "./filament-repository"
import { ListingRepositoryLive } from "./listing-repository"
import { OrderRepositoryLive } from "./order-repository"
import { PlatformRepositoryLive } from "./platform-repository"
import { PrintJobRepositoryLive } from "./print-job-repository"
import { ProductRepositoryLive } from "./product-repository"
import { SettingRepositoryLive } from "./setting-repository"
import { SpoolRepositoryLive } from "./spool-repository"
import { TransactorLive } from "./transactor"

export const RepositoriesLive = Layer.mergeAll(
	DesignRepositoryLive,
	ProductRepositoryLive,
	FilamentRepositoryLive,
	SpoolRepositoryLive,
	PrintJobRepositoryLive,
	SettingRepositoryLive,
	PlatformRepositoryLive,
	ListingRepositoryLive,
	OrderRepositoryLive,
	TransactorLive,
)
