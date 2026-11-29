import { Layer } from "effect"
import { DesignRepositoryLive } from "./design-repository"
import { FilamentRepositoryLive } from "./filament-repository"
import { ProductRepositoryLive } from "./product-repository"
import { SpoolRepositoryLive } from "./spool-repository"

export const RepositoriesLive = Layer.mergeAll(
	DesignRepositoryLive,
	ProductRepositoryLive,
	FilamentRepositoryLive,
	SpoolRepositoryLive,
)
