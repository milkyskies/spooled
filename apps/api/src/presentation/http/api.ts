import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api"
import { AdjustSpoolChanges } from "../../application/use-case/adjust-spool"
import { CreateDesignInput } from "../../application/use-case/create-design"
import { CreateFilamentInput } from "../../application/use-case/create-filament"
import { CreateListingInput } from "../../application/use-case/create-listing"
import { CreatePackagingItemInput } from "../../application/use-case/create-packaging-item"
import { CreateProductInput } from "../../application/use-case/create-product"
import { ProductCostRange } from "../../application/use-case/get-product-cost"
import { GetYearReportInput } from "../../application/use-case/get-year-report"
import { ListExpensesInput } from "../../application/use-case/list-expenses"
import { ListListingsInput } from "../../application/use-case/list-listings"
import { ListOrdersInput } from "../../application/use-case/list-orders"
import { ListPrintJobsInput } from "../../application/use-case/list-print-jobs"
import { ListProductsInput } from "../../application/use-case/list-products"
import { ListSpoolsInput } from "../../application/use-case/list-spools"
import { ListStockInput } from "../../application/use-case/list-stock"
import { ListStockMovementsInput } from "../../application/use-case/list-stock-movements"
import { LoadSpoolChanges } from "../../application/use-case/load-spool"
import { RecordExpenseInput } from "../../application/use-case/record-expense"
import { RecordOrderInput } from "../../application/use-case/record-order"
import { RecordPrintJobInput } from "../../application/use-case/record-print-job"
import { RecordShipmentDetails } from "../../application/use-case/record-shipment"
import { RecordSpoolPurchaseInput } from "../../application/use-case/record-spool-purchase"
import { RecordStockMovementInput } from "../../application/use-case/record-stock-movement"
import { SetPlatformFeeDetails } from "../../application/use-case/set-platform-fee"
import { SetProductPackagingDetails } from "../../application/use-case/set-product-packaging"
import { UpdateDesignChanges } from "../../application/use-case/update-design"
import { UpdateListingChanges } from "../../application/use-case/update-listing"
import { UpdateOrderChanges } from "../../application/use-case/update-order"
import { UpdateSettingsInput } from "../../application/use-case/update-settings"
import { DefectMustRemoveStock } from "../../domain/models/defect-must-remove-stock"
import { Design } from "../../domain/models/design"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { DuplicateDesignSlug } from "../../domain/models/duplicate-design-slug"
import { DuplicateFilamentKey } from "../../domain/models/duplicate-filament-key"
import { DuplicatePackagingItemName } from "../../domain/models/duplicate-packaging-item-name"
import { DuplicateProductSku } from "../../domain/models/duplicate-product-sku"
import { Expense } from "../../domain/models/expense"
import { FeeRuleNotFound } from "../../domain/models/fee-rule-not-found"
import { Filament } from "../../domain/models/filament"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { ListingId, ListingRecord } from "../../domain/models/listing"
import { ListingMismatch } from "../../domain/models/listing-mismatch"
import { ListingNotFound } from "../../domain/models/listing-not-found"
import { OrderDetail, OrderId } from "../../domain/models/order"
import { OrderNotFound } from "../../domain/models/order-not-found"
import { OutputsRequireSuccessfulJob } from "../../domain/models/outputs-require-successful-job"
import { PackagingItem, ProductPackaging } from "../../domain/models/packaging"
import { PackagingItemNotFound } from "../../domain/models/packaging-item-not-found"
import { ListedPlatform, PlatformFee, PlatformKey } from "../../domain/models/platform"
import { PrintJobDetail, PrintJobId } from "../../domain/models/print-job"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { ListedPrinterSlot, PrinterSlot, SlotName } from "../../domain/models/printer-slot"
import { Product } from "../../domain/models/product"
import { ProductCost } from "../../domain/models/product-cost"
import { ProductNotFound } from "../../domain/models/product-not-found"
import { Settings } from "../../domain/models/settings"
import { ListedSpool, Spool, SpoolId } from "../../domain/models/spool"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import { ProductStock, StockMovement } from "../../domain/models/stock"
import { Sku, Slug } from "../../domain/models/values"
import { YearReport } from "../../domain/models/year-report"

const DesignsGroup = HttpApiGroup.make("designs").add(
	HttpApiEndpoint.get("listDesigns", "/designs", {
		success: Schema.Array(Design),
	}),
	HttpApiEndpoint.get("getDesignBySlug", "/designs/:slug", {
		params: { slug: Slug },
		success: Design,
		error: DesignNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("createDesign", "/designs", {
		payload: CreateDesignInput,
		success: Design.pipe(HttpApiSchema.status(201)),
		error: DuplicateDesignSlug.pipe(HttpApiSchema.status(409)),
	}),
	HttpApiEndpoint.patch("updateDesign", "/designs/:slug", {
		params: { slug: Slug },
		payload: UpdateDesignChanges,
		success: Design,
		error: DesignNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

const ProductsGroup = HttpApiGroup.make("products").add(
	HttpApiEndpoint.get("listProducts", "/products", {
		query: ListProductsInput,
		success: Schema.Array(Product),
		error: DesignNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("createProduct", "/products", {
		payload: CreateProductInput,
		success: Product.pipe(HttpApiSchema.status(201)),
		error: [
			DesignNotFound.pipe(HttpApiSchema.status(404)),
			DuplicateProductSku.pipe(HttpApiSchema.status(409)),
		],
	}),
	HttpApiEndpoint.get("getProductCost", "/products/:sku/cost", {
		params: { sku: Sku },
		query: ProductCostRange,
		success: ProductCost,
		error: ProductNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

const FilamentsGroup = HttpApiGroup.make("filaments").add(
	HttpApiEndpoint.get("listFilaments", "/filaments", {
		success: Schema.Array(Filament),
	}),
	HttpApiEndpoint.post("createFilament", "/filaments", {
		payload: CreateFilamentInput,
		success: Filament.pipe(HttpApiSchema.status(201)),
		error: DuplicateFilamentKey.pipe(HttpApiSchema.status(409)),
	}),
)

const SpoolsGroup = HttpApiGroup.make("spools").add(
	HttpApiEndpoint.get("listSpools", "/spools", {
		query: ListSpoolsInput,
		success: Schema.Array(ListedSpool),
		error: FilamentNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("recordSpoolPurchase", "/spools", {
		payload: RecordSpoolPurchaseInput,
		success: Spool.pipe(HttpApiSchema.status(201)),
		error: FilamentNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.patch("adjustSpool", "/spools/:id", {
		params: { id: SpoolId },
		payload: AdjustSpoolChanges,
		success: Spool,
		error: SpoolNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

const PrintJobsGroup = HttpApiGroup.make("printJobs").add(
	HttpApiEndpoint.get("listPrintJobs", "/print-jobs", {
		query: ListPrintJobsInput,
		success: Schema.Array(PrintJobDetail),
		error: DesignNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.get("getPrintJob", "/print-jobs/:id", {
		params: { id: PrintJobId },
		success: PrintJobDetail,
		error: PrintJobNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("recordPrintJob", "/print-jobs", {
		payload: RecordPrintJobInput,
		success: PrintJobDetail.pipe(HttpApiSchema.status(201)),
		error: [
			DesignNotFound.pipe(HttpApiSchema.status(404)),
			ProductNotFound.pipe(HttpApiSchema.status(404)),
			SpoolNotFound.pipe(HttpApiSchema.status(404)),
			OutputsRequireSuccessfulJob.pipe(HttpApiSchema.status(422)),
		],
	}),
)

const SettingsGroup = HttpApiGroup.make("settings").add(
	HttpApiEndpoint.get("getSettings", "/settings", {
		success: Settings,
	}),
	HttpApiEndpoint.patch("updateSettings", "/settings", {
		payload: UpdateSettingsInput,
		success: Settings,
	}),
)

const PlatformsGroup = HttpApiGroup.make("platforms").add(
	HttpApiEndpoint.get("listPlatforms", "/platforms", {
		success: Schema.Array(ListedPlatform),
	}),
	HttpApiEndpoint.put("setPlatformFee", "/platforms/:platform/fees", {
		params: { platform: PlatformKey },
		payload: SetPlatformFeeDetails,
		success: PlatformFee,
	}),
)

const ListingsGroup = HttpApiGroup.make("listings").add(
	HttpApiEndpoint.get("listListings", "/listings", {
		query: ListListingsInput,
		success: Schema.Array(ListingRecord),
		error: ProductNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("createListing", "/listings", {
		payload: CreateListingInput,
		success: ListingRecord.pipe(HttpApiSchema.status(201)),
		error: ProductNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.patch("updateListing", "/listings/:id", {
		params: { id: ListingId },
		payload: UpdateListingChanges,
		success: ListingRecord,
		error: ListingNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

const OrdersGroup = HttpApiGroup.make("orders").add(
	HttpApiEndpoint.get("listOrders", "/orders", {
		query: ListOrdersInput,
		success: Schema.Array(OrderDetail),
	}),
	HttpApiEndpoint.post("recordOrder", "/orders", {
		payload: RecordOrderInput,
		success: OrderDetail.pipe(HttpApiSchema.status(201)),
		error: [
			ProductNotFound.pipe(HttpApiSchema.status(404)),
			ListingNotFound.pipe(HttpApiSchema.status(404)),
			ListingMismatch.pipe(HttpApiSchema.status(422)),
			FeeRuleNotFound.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.patch("updateOrder", "/orders/:id", {
		params: { id: OrderId },
		payload: UpdateOrderChanges,
		success: OrderDetail,
		error: OrderNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("recordShipment", "/orders/:orderId/shipments", {
		params: { orderId: OrderId },
		payload: RecordShipmentDetails,
		success: OrderDetail.pipe(HttpApiSchema.status(201)),
		error: OrderNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

const StockGroup = HttpApiGroup.make("stock").add(
	HttpApiEndpoint.get("listStock", "/stock", {
		query: ListStockInput,
		success: Schema.Array(ProductStock),
		error: ProductNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.get("listStockMovements", "/stock-movements", {
		query: ListStockMovementsInput,
		success: Schema.Array(StockMovement),
		error: ProductNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("recordStockMovement", "/stock-movements", {
		payload: RecordStockMovementInput,
		success: StockMovement.pipe(HttpApiSchema.status(201)),
		error: [
			ProductNotFound.pipe(HttpApiSchema.status(404)),
			DefectMustRemoveStock.pipe(HttpApiSchema.status(422)),
		],
	}),
)

const PackagingGroup = HttpApiGroup.make("packaging").add(
	HttpApiEndpoint.get("listPackagingItems", "/packaging-items", {
		success: Schema.Array(PackagingItem),
	}),
	HttpApiEndpoint.post("createPackagingItem", "/packaging-items", {
		payload: CreatePackagingItemInput,
		success: PackagingItem.pipe(HttpApiSchema.status(201)),
		error: DuplicatePackagingItemName.pipe(HttpApiSchema.status(409)),
	}),
	HttpApiEndpoint.put("setProductPackaging", "/products/:sku/packaging", {
		params: { sku: Sku },
		payload: SetProductPackagingDetails,
		success: ProductPackaging,
		error: [
			ProductNotFound.pipe(HttpApiSchema.status(404)),
			PackagingItemNotFound.pipe(HttpApiSchema.status(404)),
		],
	}),
)

const ExpensesGroup = HttpApiGroup.make("expenses").add(
	HttpApiEndpoint.get("listExpenses", "/expenses", {
		query: ListExpensesInput,
		success: Schema.Array(Expense),
	}),
	HttpApiEndpoint.post("recordExpense", "/expenses", {
		payload: RecordExpenseInput,
		success: Expense.pipe(HttpApiSchema.status(201)),
	}),
)

const ReportsGroup = HttpApiGroup.make("reports").add(
	HttpApiEndpoint.get("getYearReport", "/reports/year/:year", {
		params: GetYearReportInput.fields,
		query: { format: Schema.optionalKey(Schema.Literals(["json", "csv"])) },
		success: [
			YearReport,
			Schema.String.pipe(HttpApiSchema.asText({ contentType: "text/csv; charset=utf-8" })),
		],
	}),
)

const PrinterSlotsGroup = HttpApiGroup.make("printerSlots").add(
	HttpApiEndpoint.get("listSlots", "/printer-slots", {
		success: Schema.Array(ListedPrinterSlot),
	}),
	HttpApiEndpoint.put("loadSpool", "/printer-slots/:slot", {
		params: { slot: SlotName },
		payload: LoadSpoolChanges,
		success: PrinterSlot,
		error: SpoolNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

export class Api extends HttpApi.make("api")
	.add(
		DesignsGroup,
		ProductsGroup,
		FilamentsGroup,
		SpoolsGroup,
		PrintJobsGroup,
		SettingsGroup,
		PlatformsGroup,
		ListingsGroup,
		OrdersGroup,
		StockGroup,
		PackagingGroup,
		ExpensesGroup,
		ReportsGroup,
		PrinterSlotsGroup,
	)
	.prefix("/api") {}
