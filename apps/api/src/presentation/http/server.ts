import { BunHttpServer } from "@effect/platform-bun"
import { Effect, Layer } from "effect"
import { HttpRouter, HttpServerResponse } from "effect/http"
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api"
import { AppConfig } from "../../infrastructure/config"
import { McpServerHttpLive } from "../mcp/server"
import { Api } from "./api"
import { ApiKeyAuthLive } from "./api-key-auth"
import { DesignsHandlersLive } from "./design-handlers"
import { ExpensesHandlersLive } from "./expense-handlers"
import { FilamentsHandlersLive } from "./filament-handlers"
import { ListingsHandlersLive } from "./listing-handlers"
import { OrdersHandlersLive } from "./order-handlers"
import { PackagingHandlersLive } from "./packaging-handlers"
import { PlatesHandlersLive } from "./plate-handlers"
import { PlatformsHandlersLive } from "./platform-handlers"
import { PrintJobsHandlersLive } from "./print-job-handlers"
import { PrinterSlotsHandlersLive } from "./printer-slot-handlers"
import { ProductsHandlersLive } from "./product-handlers"
import { QueueHandlersLive } from "./queue-handlers"
import { ReportsHandlersLive } from "./report-handlers"
import { SettingsHandlersLive } from "./settings-handlers"
import { SpoolsHandlersLive } from "./spool-handlers"
import { StockHandlersLive } from "./stock-handlers"

const ApiRoutes = HttpApiBuilder.layer(Api, { openapiPath: "/api/openapi.json" }).pipe(
	Layer.provide([
		DesignsHandlersLive,
		ProductsHandlersLive,
		FilamentsHandlersLive,
		SpoolsHandlersLive,
		PrintJobsHandlersLive,
		SettingsHandlersLive,
		PlatformsHandlersLive,
		ListingsHandlersLive,
		OrdersHandlersLive,
		StockHandlersLive,
		PackagingHandlersLive,
		ExpensesHandlersLive,
		ReportsHandlersLive,
		PrinterSlotsHandlersLive,
		PlatesHandlersLive,
		QueueHandlersLive,
	]),
)

const DocsRoutes = HttpApiScalar.layerCdn(Api, { path: "/api/docs" })

const HealthRoute = HttpRouter.add(
	"GET",
	"/api/health",
	HttpServerResponse.jsonUnsafe({ status: "ok" }),
)

export const HttpServerLive = HttpRouter.serve(
	Layer.mergeAll(ApiRoutes, DocsRoutes, HealthRoute, McpServerHttpLive, ApiKeyAuthLive),
).pipe(
	Layer.provide(
		Layer.unwrap(
			Effect.gen(function* () {
				const config = yield* AppConfig

				return BunHttpServer.layer({ port: config.port })
			}),
		),
	),
)
