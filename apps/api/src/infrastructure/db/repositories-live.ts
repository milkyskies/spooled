import { Layer } from "effect"
import { DesignRepositoryLive } from "./design-repository"
import { FilamentRepositoryLive } from "./filament-repository"
import { PrintJobRepositoryLive } from "./print-job-repository"
import { PrinterSlotRepositoryLive } from "./printer-slot-repository"
import { ProductRepositoryLive } from "./product-repository"
import { SpoolRepositoryLive } from "./spool-repository"
import { TransactorLive } from "./transactor"

export const RepositoriesLive = Layer.mergeAll(
	DesignRepositoryLive,
	ProductRepositoryLive,
	FilamentRepositoryLive,
	SpoolRepositoryLive,
	PrintJobRepositoryLive,
	PrinterSlotRepositoryLive,
	TransactorLive,
)
