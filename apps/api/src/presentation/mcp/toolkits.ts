import { Context, Layer } from "effect"
import { McpServer, Tool } from "effect/ai"
import { ActionsToolHandlersLive, ActionsToolkit } from "./action-tools"
import { agentWriteMiddleware } from "./agent-write-middleware"
import { BedsToolHandlersLive, BedsToolkit } from "./bed-tools"
import { CatalogueToolHandlersLive, CatalogueToolkit } from "./catalogue-tools"
import { CompetitorsToolHandlersLive, CompetitorsToolkit } from "./competitor-tools"
import { CostToolHandlersLive, CostToolkit } from "./cost-tools"
import { DesignsToolHandlersLive, DesignsToolkit } from "./design-tools"
import { ExpensesToolHandlersLive, ExpensesToolkit } from "./expense-tools"
import { FilamentTestsToolHandlersLive, FilamentTestsToolkit } from "./filament-test-tools"
import { FittedToolHandlersLive, FittedToolkit } from "./fitted-tools"
import { ListingsToolHandlersLive, ListingsToolkit } from "./listing-tools"
import { NozzlesToolHandlersLive, NozzlesToolkit } from "./nozzle-tools"
import { OrdersToolHandlersLive, OrdersToolkit } from "./order-tools"
import { PackagingToolHandlersLive, PackagingToolkit } from "./packaging-tools"
import { PlatesToolHandlersLive, PlatesToolkit } from "./plate-tools"
import { PlateVersionsToolHandlersLive, PlateVersionsToolkit } from "./plate-version-tools"
import { PlatformsToolHandlersLive, PlatformsToolkit } from "./platform-tools"
import { PrintJobsToolHandlersLive, PrintJobsToolkit } from "./print-job-tools"
import { PrinterSlotsToolHandlersLive, PrinterSlotsToolkit } from "./printer-slot-tools"
import { PrinterToolHandlersLive, PrinterToolkit } from "./printer-tools"
import { QueueToolHandlersLive, QueueToolkit } from "./queue-tools"
import { ReportsToolHandlersLive, ReportsToolkit } from "./report-tools"
import { ShoppingToolHandlersLive, ShoppingToolkit } from "./shopping-tools"
import { SpoolsToolHandlersLive, SpoolsToolkit } from "./spool-tools"
import { StockToolHandlersLive, StockToolkit } from "./stock-tools"
import { StudioToolHandlersLive, StudioToolkit } from "./studio-tools"
import { TasksToolHandlersLive, TasksToolkit } from "./task-tools"
import { currentToolMiddleware } from "./tool-failure"
import { UpkeepToolHandlersLive, UpkeepToolkit } from "./upkeep-tools"
import { WorkshopItemsToolHandlersLive, WorkshopItemsToolkit } from "./workshop-item-tools"

export const toolkits = [
	DesignsToolkit,
	TasksToolkit,
	CatalogueToolkit,
	FilamentTestsToolkit,
	SpoolsToolkit,
	PrintJobsToolkit,
	CostToolkit,
	PlatformsToolkit,
	ListingsToolkit,
	CompetitorsToolkit,
	OrdersToolkit,
	StockToolkit,
	PackagingToolkit,
	ExpensesToolkit,
	WorkshopItemsToolkit,
	ShoppingToolkit,
	ReportsToolkit,
	PrinterSlotsToolkit,
	NozzlesToolkit,
	BedsToolkit,
	FittedToolkit,
	PlatesToolkit,
	QueueToolkit,
	PrinterToolkit,
	StudioToolkit,
	ActionsToolkit,
	UpkeepToolkit,
	PlateVersionsToolkit,
]

export const readOnlyTools: ReadonlySet<string> = new Set(
	toolkits.flatMap((toolkit) =>
		Object.values(toolkit.tools)
			.filter((tool) => Context.get(tool.annotations, Tool.Readonly))
			.map((tool) => tool.name),
	),
)

export const McpToolkitsLive = Layer.mergeAll(
	agentWriteMiddleware(readOnlyTools),
	currentToolMiddleware,
	McpServer.toolkit(DesignsToolkit).pipe(Layer.provide(DesignsToolHandlersLive)),
	McpServer.toolkit(TasksToolkit).pipe(Layer.provide(TasksToolHandlersLive)),
	McpServer.toolkit(CatalogueToolkit).pipe(Layer.provide(CatalogueToolHandlersLive)),
	McpServer.toolkit(FilamentTestsToolkit).pipe(Layer.provide(FilamentTestsToolHandlersLive)),
	McpServer.toolkit(SpoolsToolkit).pipe(Layer.provide(SpoolsToolHandlersLive)),
	McpServer.toolkit(PrintJobsToolkit).pipe(Layer.provide(PrintJobsToolHandlersLive)),
	McpServer.toolkit(CostToolkit).pipe(Layer.provide(CostToolHandlersLive)),
	McpServer.toolkit(PlatformsToolkit).pipe(Layer.provide(PlatformsToolHandlersLive)),
	McpServer.toolkit(ListingsToolkit).pipe(Layer.provide(ListingsToolHandlersLive)),
	McpServer.toolkit(CompetitorsToolkit).pipe(Layer.provide(CompetitorsToolHandlersLive)),
	McpServer.toolkit(OrdersToolkit).pipe(Layer.provide(OrdersToolHandlersLive)),
	McpServer.toolkit(StockToolkit).pipe(Layer.provide(StockToolHandlersLive)),
	McpServer.toolkit(PackagingToolkit).pipe(Layer.provide(PackagingToolHandlersLive)),
	McpServer.toolkit(ExpensesToolkit).pipe(Layer.provide(ExpensesToolHandlersLive)),
	McpServer.toolkit(WorkshopItemsToolkit).pipe(Layer.provide(WorkshopItemsToolHandlersLive)),
	McpServer.toolkit(ShoppingToolkit).pipe(Layer.provide(ShoppingToolHandlersLive)),
	McpServer.toolkit(ReportsToolkit).pipe(Layer.provide(ReportsToolHandlersLive)),
	McpServer.toolkit(PrinterSlotsToolkit).pipe(Layer.provide(PrinterSlotsToolHandlersLive)),
	McpServer.toolkit(NozzlesToolkit).pipe(Layer.provide(NozzlesToolHandlersLive)),
	McpServer.toolkit(BedsToolkit).pipe(Layer.provide(BedsToolHandlersLive)),
	McpServer.toolkit(FittedToolkit).pipe(Layer.provide(FittedToolHandlersLive)),
	McpServer.toolkit(PlatesToolkit).pipe(Layer.provide(PlatesToolHandlersLive)),
	McpServer.toolkit(PlateVersionsToolkit).pipe(Layer.provide(PlateVersionsToolHandlersLive)),
	McpServer.toolkit(QueueToolkit).pipe(Layer.provide(QueueToolHandlersLive)),
	McpServer.toolkit(PrinterToolkit).pipe(Layer.provide(PrinterToolHandlersLive)),
	McpServer.toolkit(StudioToolkit).pipe(Layer.provide(StudioToolHandlersLive)),
	McpServer.toolkit(ActionsToolkit).pipe(Layer.provide(ActionsToolHandlersLive)),
	McpServer.toolkit(UpkeepToolkit).pipe(Layer.provide(UpkeepToolHandlersLive)),
)
