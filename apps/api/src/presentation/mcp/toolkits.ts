import { Layer } from "effect"
import { McpServer } from "effect/ai"
import { CatalogueToolHandlersLive, CatalogueToolkit } from "./catalogue-tools"
import { DesignsToolHandlersLive, DesignsToolkit } from "./design-tools"
import { SpoolsToolHandlersLive, SpoolsToolkit } from "./spool-tools"

export const McpToolkitsLive = Layer.mergeAll(
	McpServer.toolkit(DesignsToolkit).pipe(Layer.provide(DesignsToolHandlersLive)),
	McpServer.toolkit(CatalogueToolkit).pipe(Layer.provide(CatalogueToolHandlersLive)),
	McpServer.toolkit(SpoolsToolkit).pipe(Layer.provide(SpoolsToolHandlersLive)),
)
