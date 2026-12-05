import { fileURLToPath } from "node:url"
import { BunHttpServer } from "@effect/platform-bun"
import { Effect, Layer } from "effect"
import { HttpRouter, HttpServerResponse } from "effect/http"
import { HttpApiBuilder, HttpApiScalar } from "effect/http-api"
import { AppConfig } from "../../infrastructure/config"
import { McpServerHttpLive } from "../mcp/server"
import { ActionsHandlersLive } from "./action-handlers"
import { AlertsHandlersLive } from "./alert-handlers"
import { Api } from "./api"
import { apiKeyAuthLive } from "./api-key-auth"
import { AssistantsHandlersLive } from "./assistant-handlers"
import { BedsHandlersLive } from "./bed-handlers"
import { CameraHandlersLive } from "./camera-handlers"
import { CompetitorsHandlersLive } from "./competitor-handlers"
import { DesignsHandlersLive } from "./design-handlers"
import { ExpensesHandlersLive } from "./expense-handlers"
import { FilamentsHandlersLive } from "./filament-handlers"
import { FilamentTestsHandlersLive } from "./filament-test-handlers"
import { FittedHandlersLive } from "./fitted-handlers"
import { FailureResponsesLive } from "./http-failure"
import { ListingsHandlersLive } from "./listing-handlers"
import { NozzlesHandlersLive } from "./nozzle-handlers"
import { OrdersHandlersLive } from "./order-handlers"
import { PackagingHandlersLive } from "./packaging-handlers"
import { PlatesHandlersLive } from "./plate-handlers"
import { PlateVersionsHandlersLive } from "./plate-version-handlers"
import { PlatformsHandlersLive } from "./platform-handlers"
import { PrintJobsHandlersLive } from "./print-job-handlers"
import { PrinterHandlersLive } from "./printer-handlers"
import { PrinterSlotsHandlersLive } from "./printer-slot-handlers"
import { ProductsHandlersLive } from "./product-handlers"
import { QueueHandlersLive } from "./queue-handlers"
import { ReportsHandlersLive } from "./report-handlers"
import { SettingsHandlersLive } from "./settings-handlers"
import { ShoppingHandlersLive } from "./shopping-handlers"
import { PrintFilesHandlersLive, SlicedFilesHandlersLive } from "./sliced-file-handlers"
import { SpoolsHandlersLive } from "./spool-handlers"
import { StockHandlersLive } from "./stock-handlers"
import { PresetBundlesHandlersLive, StudioHandlersLive } from "./studio-handlers"
import { TasksHandlersLive } from "./task-handlers"
import { UpkeepHandlersLive } from "./upkeep-handlers"
import { WorkshopItemsHandlersLive } from "./workshop-item-handlers"

const ApiRoutes = HttpApiBuilder.layer(Api, { openapiPath: "/api/openapi.json" }).pipe(
	Layer.provide([
		DesignsHandlersLive,
		TasksHandlersLive,
		ProductsHandlersLive,
		FilamentsHandlersLive,
		FilamentTestsHandlersLive,
		SpoolsHandlersLive,
		PrintJobsHandlersLive,
		SettingsHandlersLive,
		PlatformsHandlersLive,
		CompetitorsHandlersLive,
		AssistantsHandlersLive,
		ListingsHandlersLive,
		OrdersHandlersLive,
		StockHandlersLive,
		PackagingHandlersLive,
		ExpensesHandlersLive,
		WorkshopItemsHandlersLive,
		ShoppingHandlersLive,
		ReportsHandlersLive,
		PrinterSlotsHandlersLive,
		NozzlesHandlersLive,
		BedsHandlersLive,
		FittedHandlersLive,
		PlatesHandlersLive,
		SlicedFilesHandlersLive,
		PrintFilesHandlersLive,
		StudioHandlersLive,
		PresetBundlesHandlersLive,
		ActionsHandlersLive,
		PlateVersionsHandlersLive,
		QueueHandlersLive,
		PrinterHandlersLive,
		CameraHandlersLive,
		AlertsHandlersLive,
		UpkeepHandlersLive,
	]),
	Layer.provide(FailureResponsesLive),
)

const DocsRoutes = HttpApiScalar.layerCdn(Api, { path: "/api/docs" })

const HealthRoute = HttpRouter.add(
	"GET",
	"/api/health",
	HttpServerResponse.jsonUnsafe({ status: "ok" }),
)

// Where building apps/web puts the frontend.
const frontendRoot = fileURLToPath(new URL("../../../../web/dist", import.meta.url))

export const HttpServerLive = HttpRouter.serve(
	Layer.mergeAll(
		ApiRoutes,
		DocsRoutes,
		HealthRoute,
		McpServerHttpLive,
		apiKeyAuthLive(frontendRoot),
	),
).pipe(
	Layer.provide(
		Layer.unwrap(
			Effect.gen(function* () {
				const config = yield* AppConfig

				// A camera check waits up to 15 seconds for the first picture, longer than Bun's default of 10 seconds without a byte.
				return BunHttpServer.layer({ port: config.port, idleTimeout: 30 })
			}),
		),
	),
)
