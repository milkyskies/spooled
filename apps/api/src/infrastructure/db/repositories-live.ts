import { Layer } from "effect"
import { ApiKeyRepositoryLive } from "./api-key-repository"
import { DesignRepositoryLive } from "./design-repository"
import { FilamentRepositoryLive } from "./filament-repository"
import { PrintJobRepositoryLive } from "./print-job-repository"
import { ProductRepositoryLive } from "./product-repository"
import { SpoolRepositoryLive } from "./spool-repository"
import { TransactorLive } from "./transactor"

export const RepositoriesLive = Layer.mergeAll(
	ApiKeyRepositoryLive,
	DesignRepositoryLive,
	ProductRepositoryLive,
	FilamentRepositoryLive,
	SpoolRepositoryLive,
	PrintJobRepositoryLive,
	TransactorLive,
)
