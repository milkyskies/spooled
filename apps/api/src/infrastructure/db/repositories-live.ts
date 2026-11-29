import { Layer } from "effect"
import { ApiKeyRepositoryLive } from "./api-key-repository"
import { DesignRepositoryLive } from "./design-repository"
import { FilamentRepositoryLive } from "./filament-repository"
import { ListingRepositoryLive } from "./listing-repository"
import { OrderRepositoryLive } from "./order-repository"
import { PlatformRepositoryLive } from "./platform-repository"
import { PrintJobRepositoryLive } from "./print-job-repository"
import { PrinterSlotRepositoryLive } from "./printer-slot-repository"
import { ProductRepositoryLive } from "./product-repository"
import { SettingRepositoryLive } from "./setting-repository"
import { SpoolRepositoryLive } from "./spool-repository"
import { TransactorLive } from "./transactor"

export const RepositoriesLive = Layer.mergeAll(
	ApiKeyRepositoryLive,
	DesignRepositoryLive,
	ProductRepositoryLive,
	FilamentRepositoryLive,
	SpoolRepositoryLive,
	PrintJobRepositoryLive,
	SettingRepositoryLive,
	PlatformRepositoryLive,
	ListingRepositoryLive,
	OrderRepositoryLive,
	PrinterSlotRepositoryLive,
	TransactorLive,
)
