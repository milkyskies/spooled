import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api"
import { AddListingImagesDetails } from "../../application/use-case/add-listing-images"
import { AddQueueEntryInput } from "../../application/use-case/add-queue-entry"
import { AddShoppingItemInput } from "../../application/use-case/add-shopping-item"
import { AdjustSpoolChanges } from "../../application/use-case/adjust-spool"
import { AnswerPrintQuestionChanges } from "../../application/use-case/answer-print-question"
import { SetPrinterBaselineInput } from "../../application/use-case/change-upkeep"
import { ConfirmSpoolImportInput } from "../../application/use-case/confirm-spool-import"
import { CopyListingContentDetails } from "../../application/use-case/copy-listing-content"
import { CorrectSpoolPurchaseChanges } from "../../application/use-case/correct-spool-purchase"
import { CreateBedInput } from "../../application/use-case/create-bed"
import { CreateDesignInput } from "../../application/use-case/create-design"
import { CreateFilamentInput } from "../../application/use-case/create-filament"
import { CreateListingInput } from "../../application/use-case/create-listing"
import { CreateNozzleInput } from "../../application/use-case/create-nozzle"
import { CreatePackagingItemInput } from "../../application/use-case/create-packaging-item"
import { CreatePlateInput } from "../../application/use-case/create-plate"
import { CreateProductInput } from "../../application/use-case/create-product"
import { CreateTasksInput } from "../../application/use-case/create-tasks"
import { CreateUpkeepTaskInput } from "../../application/use-case/create-upkeep-task"
import { CreateWorkshopItemInput } from "../../application/use-case/create-workshop-item"
import { DeleteCompetitorSnapshotInput } from "../../application/use-case/delete-competitor-snapshot"
import { GetOwnPrintsInput } from "../../application/use-case/get-own-prints"
import { GetPrintStatisticsInput } from "../../application/use-case/get-print-statistics"
import { GetPrinterHistoryInput } from "../../application/use-case/get-printer-history"
import { ProductCostRange } from "../../application/use-case/get-product-cost"
import { GetYearReportInput } from "../../application/use-case/get-year-report"
import { ListAgentWritesInput } from "../../application/use-case/list-agent-writes"
import { ListCompetitorSnapshotsInput } from "../../application/use-case/list-competitor-snapshots"
import { ListExpensesInput } from "../../application/use-case/list-expenses"
import { ListFilamentTestsInput } from "../../application/use-case/list-filament-tests"
import { ListListingsInput } from "../../application/use-case/list-listings"
import { ListOrdersInput } from "../../application/use-case/list-orders"
import { OwedPrints } from "../../application/use-case/list-owed-prints"
import { ListPlatesInput } from "../../application/use-case/list-plates"
import { ListPrintJobsInput } from "../../application/use-case/list-print-jobs"
import { ListProductsInput } from "../../application/use-case/list-products"
import { ListShoppingListInput } from "../../application/use-case/list-shopping-list"
import { ListSpoolsInput } from "../../application/use-case/list-spools"
import { ListStockInput } from "../../application/use-case/list-stock"
import { ListStockMovementsInput } from "../../application/use-case/list-stock-movements"
import { ListTasksInput } from "../../application/use-case/list-tasks"
import { ListWorkshopItemsInput } from "../../application/use-case/list-workshop-items"
import { LoadSpoolChanges } from "../../application/use-case/load-spool"
import { MarkShoppingItemBoughtChanges } from "../../application/use-case/mark-shopping-item-bought"
import { OwnerUpkeepDonePayload } from "../../application/use-case/mark-upkeep-done"
import { PlanQueueResult } from "../../application/use-case/plan-queue"
import { PreviewSpoolImportInput } from "../../application/use-case/preview-spool-import"
import { RecordExpenseInput } from "../../application/use-case/record-expense"
import { RecordFilamentTestInput } from "../../application/use-case/record-filament-test"
import { RecordOrderInput } from "../../application/use-case/record-order"
import { RecordPrintJobInput } from "../../application/use-case/record-print-job"
import { RecordShipmentDetails } from "../../application/use-case/record-shipment"
import { RecordSpoolPurchaseInput } from "../../application/use-case/record-spool-purchase"
import { RecordStockMovementInput } from "../../application/use-case/record-stock-movement"
import { RegisterAlertPhoneInput } from "../../application/use-case/register-alert-phone"
import { ReorderListingImagesDetails } from "../../application/use-case/reorder-listing-images"
import { SaveCompetitorSnapshotDetails } from "../../application/use-case/save-competitor-snapshot"
import { SetDesignSizesDetails } from "../../application/use-case/set-design-sizes"
import { SetFittedChanges } from "../../application/use-case/set-fitted"
import { SetPlatformFeeDetails } from "../../application/use-case/set-platform-fee"
import { SetPlatformRulesChanges } from "../../application/use-case/set-platform-rules"
import { SetProductPackagingDetails } from "../../application/use-case/set-product-packaging"
import { SetStockTargetDetails } from "../../application/use-case/set-stock-target"
import { SkipObjectsInput } from "../../application/use-case/skip-objects"
import { UpdateAlertSettingsChanges } from "../../application/use-case/update-alert-settings"
import { UpdateBedChanges } from "../../application/use-case/update-bed"
import { UpdateDesignChanges } from "../../application/use-case/update-design"
import { UpdateExpenseChanges } from "../../application/use-case/update-expense"
import { UpdateFilamentChanges } from "../../application/use-case/update-filament"
import { UpdateFilamentTestChanges } from "../../application/use-case/update-filament-test"
import { UpdateListingChanges } from "../../application/use-case/update-listing"
import { UpdateListingImageChanges } from "../../application/use-case/update-listing-image"
import { UpdateNozzleChanges } from "../../application/use-case/update-nozzle"
import { UpdateOrderChanges } from "../../application/use-case/update-order"
import { UpdatePlateChanges } from "../../application/use-case/update-plate"
import { UpdatePrintJobChanges } from "../../application/use-case/update-print-job"
import { UpdateProductChanges } from "../../application/use-case/update-product"
import { UpdateQueueEntryChanges } from "../../application/use-case/update-queue-entry"
import { UpdateReorderSettingsChanges } from "../../application/use-case/update-reorder-settings"
import { UpdateSettingsInput } from "../../application/use-case/update-settings"
import { UpdateShoppingItemChanges } from "../../application/use-case/update-shopping-item"
import { UpdateTaskChanges } from "../../application/use-case/update-task"
import { UpdateWorkshopItemChanges } from "../../application/use-case/update-workshop-item"
import { Action, ActionId, ActionState } from "../../domain/models/action"
import { AgentWrite, Assistant } from "../../domain/models/agent-write"
import { AlertOverview } from "../../domain/models/alert-entry"
import { AlertPhone, AlertPhoneId } from "../../domain/models/alert-phone"
import { AlertSettings } from "../../domain/models/alert-settings"
import { AnsweredPrintJob } from "../../domain/models/answered-print-job"
import { Bed } from "../../domain/models/bed"
import { CashTotal } from "../../domain/models/cash-total"
import { ColourNames } from "../../domain/models/colour-names"
import { CompetitorSnapshot } from "../../domain/models/competitor-snapshot"
import { Design } from "../../domain/models/design"
import { DesignCosts } from "../../domain/models/design-costs"
import { DesignRender, DesignRenderId } from "../../domain/models/design-render"
import { DesignSize } from "../../domain/models/design-size"
import { Expense, ExpenseId } from "../../domain/models/expense"
import { FailureRecord } from "../../domain/models/failure-record"
import { Filament } from "../../domain/models/filament"
import { FilamentTest, FilamentTestId } from "../../domain/models/filament-test"
import { Fitted } from "../../domain/models/fitted"
import { FittedPosition } from "../../domain/models/fitted-position"
import { ListingId } from "../../domain/models/listing"
import { ListingDetail } from "../../domain/models/listing-detail"
import { ListingImageId } from "../../domain/models/listing-image"
import { LivePrinterStatus } from "../../domain/models/live-printer-status"
import { Nozzle } from "../../domain/models/nozzle"
import { OrderDetail, OrderId } from "../../domain/models/order"
import { OwnPrints } from "../../domain/models/own-prints"
import { PackagingItem, ProductPackaging } from "../../domain/models/packaging"
import { ListedPlate, PlateRecord } from "../../domain/models/plate"
import { PlateClearance } from "../../domain/models/plate-clearance"
import { PlateId } from "../../domain/models/plate-id"
import { PlateObjects } from "../../domain/models/plate-objects"
import { PlateVersion, PlateVersionId } from "../../domain/models/plate-version"
import { ListedPlatform, PlatformFee, PlatformKey } from "../../domain/models/platform"
import { PresetSyncStatus } from "../../domain/models/preset-sync"
import { PrintEvent } from "../../domain/models/print-event"
import { PrintJobDetail } from "../../domain/models/print-job"
import { CorrectedPrintJob, PrintJobEdit } from "../../domain/models/print-job-edit"
import { PrintJobId } from "../../domain/models/print-job-id"
import { PrintPhoto, PrintPhotoCount, PrintPhotoId } from "../../domain/models/print-photo"
import { PrintQuestion } from "../../domain/models/print-question"
import { PrintStart } from "../../domain/models/print-start"
import { PrintStatistics } from "../../domain/models/print-statistics"
import { PrinterCommand, PrinterControlStatus } from "../../domain/models/printer-command"
import { PrinterHistory } from "../../domain/models/printer-sample"
import { HeaterName, SpeedLevel, TargetC } from "../../domain/models/printer-setting"
import { ListedPrinterSlot, PrinterSlot, SlotName } from "../../domain/models/printer-slot"
import { Product } from "../../domain/models/product"
import { ProductCostBreakdown } from "../../domain/models/product-cost"
import { QueueDay } from "../../domain/models/queue-day"
import { CheckedQueueEntry, QueuedEntry, QueueEntryId } from "../../domain/models/queue-entry"
import { ReorderForecast, ReorderSettings } from "../../domain/models/reorder"
import { Settings } from "../../domain/models/settings"
import { ShoppingItem, ShoppingItemId } from "../../domain/models/shopping-item"
import { SlicedFileId, SlicedFileInfo, StoredSlicedFile } from "../../domain/models/sliced-file"
import { SlotMismatch } from "../../domain/models/slot-mismatch"
import { ListedSpool, Spool, SpoolId } from "../../domain/models/spool"
import { SpoolChange } from "../../domain/models/spool-change"
import { SpoolCharge } from "../../domain/models/spool-charge"
import { SpoolImportPreview, SpoolImportResult } from "../../domain/models/spool-file"
import { CorrectedSpoolPurchase, PurchaseEffect } from "../../domain/models/spool-purchase"
import { ProductStock, StockMovement } from "../../domain/models/stock"
import { StudioFilament } from "../../domain/models/studio-filament"
import { SetStudioSlotInput, StudioJob, StudioPresets } from "../../domain/models/studio-job"
import { StudioSlot } from "../../domain/models/studio-slot"
import { Task, TaskId } from "../../domain/models/task"
import {
	UpkeepLogEntry,
	UpkeepLogEntryId,
	UpkeepOverview,
	UpkeepTaskId,
} from "../../domain/models/upkeep"
import { BedKey, FilamentKey, NonBlankText, NozzleKey, Sku, Slug } from "../../domain/models/values"
import { WorkshopItem, WorkshopItemId } from "../../domain/models/workshop-item"
import { YearReport } from "../../domain/models/year-report"
import { FailureResponses } from "./http-failure"

// The server ignores the type a file claims, so one schema stands for a picture of any type.
const PictureBytes = Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array({ contentType: "image/*" }))

// The handler reads the form itself, so this only describes it: a file part named file and an optional text part named caption.
const MultipartPicture = Schema.Struct({
	file: Schema.Uint8Array,
	caption: Schema.optional(Schema.String),
}).pipe(HttpApiSchema.asMultipart())

const DesignsGroup = HttpApiGroup.make("designs").add(
	HttpApiEndpoint.get("listDesigns", "/designs", {
		success: Schema.Array(Design),
	}),
	HttpApiEndpoint.get("getDesignBySlug", "/designs/:slug", {
		params: { slug: Slug },
		success: Design,
	}),
	HttpApiEndpoint.post("createDesign", "/designs", {
		payload: CreateDesignInput,
		success: Design.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.patch("updateDesign", "/designs/:slug", {
		params: { slug: Slug },
		payload: UpdateDesignChanges,
		success: Design,
	}),
	HttpApiEndpoint.get("getDesignPicture", "/designs/:slug/picture", {
		params: { slug: Slug },
		success: PictureBytes,
	}),
	HttpApiEndpoint.put("putDesignPicture", "/designs/:slug/picture", {
		params: { slug: Slug },
		payload: PictureBytes,
		success: Design,
	}),
	HttpApiEndpoint.delete("deleteDesignPicture", "/designs/:slug/picture", {
		params: { slug: Slug },
		success: Design,
	}),
	HttpApiEndpoint.get("listDesignRenders", "/designs/:slug/renders", {
		params: { slug: Slug },
		success: Schema.Array(DesignRender),
	}),
	HttpApiEndpoint.post("addDesignRender", "/designs/:slug/renders", {
		params: { slug: Slug },
		payload: MultipartPicture,
		success: DesignRender.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.get("getDesignRenderFile", "/designs/:slug/renders/:renderId/file", {
		params: { slug: Slug, renderId: DesignRenderId },
		success: PictureBytes,
	}),
	HttpApiEndpoint.delete("removeDesignRender", "/designs/:slug/renders/:renderId", {
		params: { slug: Slug, renderId: DesignRenderId },
		success: HttpApiSchema.NoContent,
	}),
	HttpApiEndpoint.get("listDesignSizes", "/designs/:slug/sizes", {
		params: { slug: Slug },
		success: Schema.Array(DesignSize),
	}),
	HttpApiEndpoint.put("setDesignSizes", "/designs/:slug/sizes", {
		params: { slug: Slug },
		payload: SetDesignSizesDetails,
		success: Schema.Array(DesignSize),
	}),
	HttpApiEndpoint.get("getDesignCosts", "/designs/:slug/costs", {
		params: { slug: Slug },
		success: DesignCosts,
	}),
	HttpApiEndpoint.get("listDesignCosts", "/design-costs", {
		success: Schema.Array(DesignCosts),
	}),
)

const TasksGroup = HttpApiGroup.make("tasks").add(
	HttpApiEndpoint.get("listTasks", "/tasks", {
		query: ListTasksInput,
		success: Schema.Array(Task),
	}),
	HttpApiEndpoint.post("createTasks", "/tasks", {
		payload: CreateTasksInput,
		success: Schema.Array(Task).pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.patch("updateTask", "/tasks/:id", {
		params: { id: TaskId },
		payload: UpdateTaskChanges,
		success: Task,
	}),
	HttpApiEndpoint.post("completeTask", "/tasks/:id/complete", {
		params: { id: TaskId },
		success: Task,
	}),
	HttpApiEndpoint.post("reopenTask", "/tasks/:id/reopen", {
		params: { id: TaskId },
		success: Task,
	}),
	HttpApiEndpoint.delete("deleteTask", "/tasks/:id", {
		params: { id: TaskId },
		success: Task,
	}),
)

const UpkeepGroup = HttpApiGroup.make("upkeep").add(
	HttpApiEndpoint.get("getUpkeep", "/upkeep", { success: UpkeepOverview }),
	HttpApiEndpoint.post("createUpkeepTask", "/upkeep/tasks", {
		payload: CreateUpkeepTaskInput,
		success: Schema.Struct({ id: UpkeepTaskId }).pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.delete("deleteUpkeepTask", "/upkeep/tasks/:id", {
		params: { id: UpkeepTaskId },
		success: HttpApiSchema.NoContent,
	}),
	HttpApiEndpoint.post("markUpkeepDone", "/upkeep/tasks/:id/done", {
		params: { id: UpkeepTaskId },
		payload: OwnerUpkeepDonePayload,
		success: UpkeepLogEntry,
	}),
	HttpApiEndpoint.delete("deleteUpkeepLogEntry", "/upkeep/log/:id", {
		params: { id: UpkeepLogEntryId },
		success: HttpApiSchema.NoContent,
	}),
	HttpApiEndpoint.put("setPrinterBaseline", "/upkeep/printer-baseline", {
		payload: SetPrinterBaselineInput,
		success: HttpApiSchema.NoContent,
	}),
)

const ProductsGroup = HttpApiGroup.make("products").add(
	HttpApiEndpoint.get("listProducts", "/products", {
		query: ListProductsInput,
		success: Schema.Array(Product),
	}),
	HttpApiEndpoint.post("createProduct", "/products", {
		payload: CreateProductInput,
		success: Product.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.patch("updateProduct", "/products/:sku", {
		params: { sku: Sku },
		payload: UpdateProductChanges,
		success: Product,
	}),
	HttpApiEndpoint.get("getProductCost", "/products/:sku/cost", {
		params: { sku: Sku },
		query: ProductCostRange,
		success: ProductCostBreakdown,
	}),
	HttpApiEndpoint.put("setStockTarget", "/products/:sku/stock-target", {
		params: { sku: Sku },
		payload: SetStockTargetDetails,
		success: Product,
	}),
)

const FilamentsGroup = HttpApiGroup.make("filaments").add(
	HttpApiEndpoint.get("listFilaments", "/filaments", {
		success: Schema.Array(Filament),
	}),
	HttpApiEndpoint.get("listStudioFilaments", "/filaments/studio", {
		success: Schema.Array(StudioFilament),
	}),
	HttpApiEndpoint.post("createFilament", "/filaments", {
		payload: CreateFilamentInput,
		success: Filament.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.patch("updateFilament", "/filaments/:key", {
		params: { key: FilamentKey },
		payload: UpdateFilamentChanges,
		success: Filament,
	}),
)

const FilamentTestsGroup = HttpApiGroup.make("filamentTests").add(
	HttpApiEndpoint.get("listFilamentTests", "/filament-tests", {
		query: ListFilamentTestsInput,
		success: Schema.Array(FilamentTest),
	}),
	HttpApiEndpoint.post("recordFilamentTest", "/filament-tests", {
		payload: RecordFilamentTestInput,
		success: FilamentTest.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.patch("updateFilamentTest", "/filament-tests/:id", {
		params: { id: FilamentTestId },
		payload: UpdateFilamentTestChanges,
		success: FilamentTest,
	}),
	HttpApiEndpoint.delete("deleteFilamentTest", "/filament-tests/:id", {
		params: { id: FilamentTestId },
		success: FilamentTest,
	}),
)

const SpoolsGroup = HttpApiGroup.make("spools").add(
	HttpApiEndpoint.get("listSpools", "/spools", {
		query: ListSpoolsInput,
		success: Schema.Array(ListedSpool),
	}),
	HttpApiEndpoint.post("recordSpoolPurchase", "/spools", {
		payload: RecordSpoolPurchaseInput,
		success: Spool.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.get("exportSpools", "/spools/export", {
		success: Schema.String.pipe(HttpApiSchema.asText({ contentType: "text/csv; charset=utf-8" })),
	}),
	HttpApiEndpoint.post("previewSpoolImport", "/spools/import/preview", {
		payload: PreviewSpoolImportInput,
		success: SpoolImportPreview,
	}),
	HttpApiEndpoint.post("confirmSpoolImport", "/spools/import", {
		payload: ConfirmSpoolImportInput,
		success: SpoolImportResult,
	}),
	HttpApiEndpoint.patch("adjustSpool", "/spools/:id", {
		params: { id: SpoolId },
		payload: AdjustSpoolChanges,
		success: Spool,
	}),
	HttpApiEndpoint.get("listSpoolChanges", "/spools/:id/changes", {
		params: { id: SpoolId },
		success: Schema.Array(SpoolChange),
	}),
	HttpApiEndpoint.patch("correctSpoolPurchase", "/spools/:id/purchase", {
		params: { id: SpoolId },
		payload: CorrectSpoolPurchaseChanges,
		success: CorrectedSpoolPurchase,
	}),
	HttpApiEndpoint.get("getColourNames", "/colour-names", { success: ColourNames }),
	HttpApiEndpoint.get("getReorderForecast", "/reorder", { success: ReorderForecast }),
	HttpApiEndpoint.patch("updateReorderSettings", "/reorder/settings", {
		payload: UpdateReorderSettingsChanges,
		success: ReorderSettings,
	}),
	HttpApiEndpoint.post("previewSpoolPurchase", "/spools/:id/purchase-effect", {
		params: { id: SpoolId },
		payload: CorrectSpoolPurchaseChanges,
		success: PurchaseEffect,
	}),
)

const PrintJobsGroup = HttpApiGroup.make("printJobs").add(
	HttpApiEndpoint.get("listPrintJobs", "/print-jobs", {
		query: ListPrintJobsInput,
		success: Schema.Array(PrintJobDetail),
	}),
	HttpApiEndpoint.get("getPrintJob", "/print-jobs/:id", {
		params: { id: PrintJobId },
		success: PrintJobDetail,
	}),
	HttpApiEndpoint.post("recordPrintJob", "/print-jobs", {
		payload: RecordPrintJobInput,
		success: PrintJobDetail.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.patch("updatePrintJob", "/print-jobs/:id", {
		params: { id: PrintJobId },
		payload: UpdatePrintJobChanges,
		success: CorrectedPrintJob,
	}),
	HttpApiEndpoint.get("listOpenPrintQuestions", "/print-questions", {
		success: Schema.Array(PrintQuestion),
	}),
	HttpApiEndpoint.get("getPrintQuestion", "/print-jobs/:id/question", {
		params: { id: PrintJobId },
		success: PrintQuestion,
	}),
	HttpApiEndpoint.post("answerPrintQuestion", "/print-jobs/:id/question/answer", {
		params: { id: PrintJobId },
		payload: AnswerPrintQuestionChanges,
		success: AnsweredPrintJob,
	}),
	HttpApiEndpoint.get("listPrintJobEdits", "/print-jobs/:id/edits", {
		params: { id: PrintJobId },
		success: Schema.Array(PrintJobEdit),
	}),
	HttpApiEndpoint.get("listPrintJobSpoolCharges", "/print-jobs/:id/spool-charges", {
		params: { id: PrintJobId },
		success: Schema.Array(SpoolCharge),
	}),
	HttpApiEndpoint.get("listPrintPhotoCounts", "/print-photo-counts", {
		success: Schema.Array(PrintPhotoCount),
	}),
	HttpApiEndpoint.get("listPrintPhotos", "/print-jobs/:id/photos", {
		params: { id: PrintJobId },
		success: Schema.Array(PrintPhoto),
	}),
	HttpApiEndpoint.post("addPrintPhoto", "/print-jobs/:id/photos", {
		params: { id: PrintJobId },
		payload: PictureBytes,
		success: PrintPhoto.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.get("getPrintPhoto", "/print-jobs/:id/photos/:photoId", {
		params: { id: PrintJobId, photoId: PrintPhotoId },
		success: PictureBytes,
	}),
	HttpApiEndpoint.delete("removePrintPhoto", "/print-jobs/:id/photos/:photoId", {
		params: { id: PrintJobId, photoId: PrintPhotoId },
		success: HttpApiSchema.NoContent,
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
	HttpApiEndpoint.patch("setPlatformRules", "/platforms/:platform/rules", {
		params: { platform: PlatformKey },
		payload: SetPlatformRulesChanges,
		success: ListedPlatform,
	}),
)

const ListingsGroup = HttpApiGroup.make("listings").add(
	HttpApiEndpoint.get("listListings", "/listings", {
		query: ListListingsInput,
		success: Schema.Array(ListingDetail),
	}),
	HttpApiEndpoint.get("getListing", "/listings/:id", {
		params: { id: ListingId },
		success: ListingDetail,
	}),
	HttpApiEndpoint.post("createListing", "/listings", {
		payload: CreateListingInput,
		success: ListingDetail.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.patch("updateListing", "/listings/:id", {
		params: { id: ListingId },
		payload: UpdateListingChanges,
		success: ListingDetail,
	}),
	HttpApiEndpoint.post("copyListingContent", "/listings/:id/copy", {
		params: { id: ListingId },
		payload: CopyListingContentDetails,
		success: ListingDetail,
	}),
	HttpApiEndpoint.post("markListingUpdated", "/listings/:id/shop-updated", {
		params: { id: ListingId },
		success: ListingDetail,
	}),
	HttpApiEndpoint.post("addListingImages", "/listings/:id/images", {
		params: { id: ListingId },
		payload: AddListingImagesDetails,
		success: ListingDetail.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.put("reorderListingImages", "/listings/:id/images/order", {
		params: { id: ListingId },
		payload: ReorderListingImagesDetails,
		success: ListingDetail,
	}),
	HttpApiEndpoint.patch("updateListingImage", "/listings/:id/images/:imageId", {
		params: { id: ListingId, imageId: ListingImageId },
		payload: UpdateListingImageChanges,
		success: ListingDetail,
	}),
	HttpApiEndpoint.delete("removeListingImage", "/listings/:id/images/:imageId", {
		params: { id: ListingId, imageId: ListingImageId },
		success: ListingDetail,
	}),
	HttpApiEndpoint.get("getListingImageFile", "/listings/:id/images/:imageId/file", {
		params: { id: ListingId, imageId: ListingImageId },
		success: PictureBytes,
	}),
	HttpApiEndpoint.put("putListingImageFile", "/listings/:id/images/:imageId/file", {
		params: { id: ListingId, imageId: ListingImageId },
		payload: PictureBytes,
		success: ListingDetail,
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
	}),
	HttpApiEndpoint.patch("updateOrder", "/orders/:id", {
		params: { id: OrderId },
		payload: UpdateOrderChanges,
		success: OrderDetail,
	}),
	HttpApiEndpoint.post("recordShipment", "/orders/:orderId/shipments", {
		params: { orderId: OrderId },
		payload: RecordShipmentDetails,
		success: OrderDetail.pipe(HttpApiSchema.status(201)),
	}),
)

const StockGroup = HttpApiGroup.make("stock").add(
	HttpApiEndpoint.get("listStock", "/stock", {
		query: ListStockInput,
		success: Schema.Array(ProductStock),
	}),
	HttpApiEndpoint.get("listStockMovements", "/stock-movements", {
		query: ListStockMovementsInput,
		success: Schema.Array(StockMovement),
	}),
	HttpApiEndpoint.post("recordStockMovement", "/stock-movements", {
		payload: RecordStockMovementInput,
		success: StockMovement.pipe(HttpApiSchema.status(201)),
	}),
)

const PackagingGroup = HttpApiGroup.make("packaging").add(
	HttpApiEndpoint.get("listPackagingItems", "/packaging-items", {
		success: Schema.Array(PackagingItem),
	}),
	HttpApiEndpoint.post("createPackagingItem", "/packaging-items", {
		payload: CreatePackagingItemInput,
		success: PackagingItem.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.put("setProductPackaging", "/products/:sku/packaging", {
		params: { sku: Sku },
		payload: SetProductPackagingDetails,
		success: ProductPackaging,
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
	HttpApiEndpoint.patch("updateExpense", "/expenses/:id", {
		params: { id: ExpenseId },
		payload: UpdateExpenseChanges,
		success: Expense,
	}),
	HttpApiEndpoint.delete("deleteExpense", "/expenses/:id", {
		params: { id: ExpenseId },
		success: Expense,
	}),
)

const WorkshopItemsGroup = HttpApiGroup.make("workshopItems").add(
	HttpApiEndpoint.get("listWorkshopItems", "/workshop-items", {
		query: ListWorkshopItemsInput,
		success: Schema.Array(WorkshopItem),
	}),
	HttpApiEndpoint.post("createWorkshopItem", "/workshop-items", {
		payload: CreateWorkshopItemInput,
		success: WorkshopItem.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.patch("updateWorkshopItem", "/workshop-items/:id", {
		params: { id: WorkshopItemId },
		payload: UpdateWorkshopItemChanges,
		success: WorkshopItem,
	}),
	HttpApiEndpoint.delete("deleteWorkshopItem", "/workshop-items/:id", {
		params: { id: WorkshopItemId },
		success: WorkshopItem,
	}),
)

const ShoppingGroup = HttpApiGroup.make("shopping").add(
	HttpApiEndpoint.get("listShoppingList", "/shopping", {
		query: ListShoppingListInput,
		success: Schema.Array(ShoppingItem),
	}),
	HttpApiEndpoint.post("addShoppingItem", "/shopping", {
		payload: AddShoppingItemInput,
		success: ShoppingItem,
	}),
	HttpApiEndpoint.patch("updateShoppingItem", "/shopping/:id", {
		params: { id: ShoppingItemId },
		payload: UpdateShoppingItemChanges,
		success: ShoppingItem,
	}),
	HttpApiEndpoint.post("markShoppingItemBought", "/shopping/:id/bought", {
		params: { id: ShoppingItemId },
		payload: MarkShoppingItemBoughtChanges,
		success: ShoppingItem,
	}),
	HttpApiEndpoint.post("dropShoppingItem", "/shopping/:id/dropped", {
		params: { id: ShoppingItemId },
		success: ShoppingItem,
	}),
)

const ReportsGroup = HttpApiGroup.make("reports").add(
	HttpApiEndpoint.get("getCashTotal", "/reports/cash", {
		success: CashTotal,
	}),
	HttpApiEndpoint.get("getOwnPrints", "/reports/own-prints", {
		query: GetOwnPrintsInput.fields,
		success: OwnPrints,
	}),
	HttpApiEndpoint.get("getPrintStatistics", "/reports/print-statistics", {
		query: GetPrintStatisticsInput.fields,
		success: PrintStatistics,
	}),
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
	HttpApiEndpoint.get("getSlotMismatches", "/slot-mismatches", {
		success: Schema.Array(SlotMismatch),
	}),
	HttpApiEndpoint.put("loadSpool", "/printer-slots/:slot", {
		params: { slot: SlotName },
		payload: LoadSpoolChanges,
		success: PrinterSlot,
	}),
)

const NozzlesGroup = HttpApiGroup.make("nozzles").add(
	HttpApiEndpoint.get("listNozzles", "/nozzles", {
		success: Schema.Array(Nozzle),
	}),
	HttpApiEndpoint.post("createNozzle", "/nozzles", {
		payload: CreateNozzleInput,
		success: Nozzle.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.patch("updateNozzle", "/nozzles/:key", {
		params: { key: NozzleKey },
		payload: UpdateNozzleChanges,
		success: Nozzle,
	}),
)

const BedsGroup = HttpApiGroup.make("beds").add(
	HttpApiEndpoint.get("listBeds", "/beds", {
		success: Schema.Array(Bed),
	}),
	HttpApiEndpoint.post("createBed", "/beds", {
		payload: CreateBedInput,
		success: Bed.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.patch("updateBed", "/beds/:key", {
		params: { key: BedKey },
		payload: UpdateBedChanges,
		success: Bed,
	}),
)

const FittedGroup = HttpApiGroup.make("fitted").add(
	HttpApiEndpoint.get("getFitted", "/fitted", {
		success: Fitted,
	}),
	HttpApiEndpoint.put("setFitted", "/fitted/:position", {
		params: { position: FittedPosition },
		payload: SetFittedChanges,
		success: Fitted,
	}),
)

const PlatesGroup = HttpApiGroup.make("plates").add(
	HttpApiEndpoint.get("listPlates", "/plates", {
		query: ListPlatesInput,
		success: Schema.Array(ListedPlate),
	}),
	HttpApiEndpoint.post("createPlate", "/plates", {
		payload: CreatePlateInput,
		success: PlateRecord.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.patch("updatePlate", "/plates/:id", {
		params: { id: PlateId },
		payload: UpdatePlateChanges,
		success: PlateRecord,
	}),
	HttpApiEndpoint.delete("deletePlate", "/plates/:id", {
		params: { id: PlateId },
		success: PlateRecord,
	}),
)

const SlicedFileBytes = Schema.Uint8Array.pipe(
	HttpApiSchema.asUint8Array({ contentType: "application/octet-stream" }),
)

const SlicedFilesGroup = HttpApiGroup.make("slicedFiles").add(
	HttpApiEndpoint.put("putPlateSlicedFile", "/plates/:id/sliced-file", {
		params: { id: PlateId },
		query: {
			filename: Schema.optionalKey(Schema.String),
			commit: Schema.optionalKey(NonBlankText),
			note: Schema.optionalKey(NonBlankText),
		},
		payload: SlicedFileBytes,
		success: StoredSlicedFile,
	}),
	HttpApiEndpoint.get("listPlateSlicedFiles", "/plates/:id/sliced-files", {
		params: { id: PlateId },
		success: Schema.Array(SlicedFileInfo),
	}),
	HttpApiEndpoint.get("getSlicedFile", "/sliced-files/:id", {
		params: { id: SlicedFileId },
		success: SlicedFileBytes,
	}),
	HttpApiEndpoint.get("getPlatePicture", "/plates/:id/picture", {
		params: { id: PlateId },
		success: PictureBytes,
	}),
	HttpApiEndpoint.get("getPrintJobSlicedFile", "/print-jobs/:id/sliced-file", {
		params: { id: PrintJobId },
		success: Schema.OptionFromNullOr(SlicedFileInfo),
	}),
)

const ActionsGroup = HttpApiGroup.make("actions").add(
	HttpApiEndpoint.get("listActions", "/actions", {
		query: { states: Schema.optionalKey(Schema.Array(ActionState)) },
		success: Schema.Array(Action),
	}),
	HttpApiEndpoint.post("retryAction", "/actions/:id/retry", {
		params: { id: ActionId },
		success: Action,
	}),
	HttpApiEndpoint.post("skipAction", "/actions/:id/skip", {
		params: { id: ActionId },
		success: Action,
	}),
	HttpApiEndpoint.get("listPrintEvents", "/print-jobs/:id/events", {
		params: { id: PrintJobId },
		success: Schema.Array(PrintEvent),
	}),
)

const PlateVersionsGroup = HttpApiGroup.make("plateVersions").add(
	HttpApiEndpoint.get("listPlateVersions", "/plates/:id/versions", {
		params: { id: PlateId },
		success: Schema.Array(PlateVersion),
	}),
	HttpApiEndpoint.get("getPlateVersionPicture", "/plate-versions/:id/picture", {
		params: { id: PlateVersionId },
		success: PictureBytes,
	}),
	HttpApiEndpoint.put("putPlateVersionPicture", "/plate-versions/:id/picture", {
		params: { id: PlateVersionId },
		payload: PictureBytes,
		success: PlateVersion,
	}),
	HttpApiEndpoint.delete("deletePlateVersionPicture", "/plate-versions/:id/picture", {
		params: { id: PlateVersionId },
		success: PlateVersion,
	}),
)

const QueueGroup = HttpApiGroup.make("queue").add(
	HttpApiEndpoint.get("listQueue", "/queue", {
		success: Schema.Array(QueuedEntry),
	}),
	HttpApiEndpoint.get("getQueueDay", "/queue/day", {
		success: QueueDay,
	}),
	HttpApiEndpoint.get("listOwedPrints", "/queue/owed", {
		success: OwedPrints,
	}),
	HttpApiEndpoint.post("planQueue", "/queue/plan", {
		success: PlanQueueResult,
	}),
	HttpApiEndpoint.post("addQueueEntry", "/queue", {
		payload: AddQueueEntryInput,
		success: CheckedQueueEntry.pipe(HttpApiSchema.status(201)),
	}),
	HttpApiEndpoint.patch("updateQueueEntry", "/queue/:id", {
		params: { id: QueueEntryId },
		payload: UpdateQueueEntryChanges,
		success: CheckedQueueEntry,
	}),
)

// A command the driver refused is not an error here. It comes back as a failed command, so the card can offer Retry.
const PrinterGroup = HttpApiGroup.make("printer").add(
	HttpApiEndpoint.get("getPrinterStatus", "/printer/status", {
		success: LivePrinterStatus,
	}),
	HttpApiEndpoint.get("getPrinterHistory", "/printer/history", {
		query: GetPrinterHistoryInput,
		success: PrinterHistory,
	}),
	HttpApiEndpoint.get("getPrinterControl", "/printer/control", {
		success: PrinterControlStatus,
	}),
	HttpApiEndpoint.post("pausePrint", "/printer/control/pause", {
		success: PrinterCommand,
	}),
	HttpApiEndpoint.post("resumePrint", "/printer/control/resume", {
		success: PrinterCommand,
	}),
	HttpApiEndpoint.post("stopPrint", "/printer/control/stop", {
		success: PrinterCommand,
	}),
	HttpApiEndpoint.get("getPlateObjects", "/printer/objects", {
		success: PlateObjects,
	}),
	HttpApiEndpoint.post("skipObjects", "/printer/control/skip", {
		payload: SkipObjectsInput,
		success: PrinterCommand,
	}),
	HttpApiEndpoint.post("loadSlot", "/printer/control/load", {
		payload: Schema.Struct({ slot: StudioSlot }),
		success: PrinterCommand,
	}),
	HttpApiEndpoint.post("unloadSlot", "/printer/control/unload", {
		payload: Schema.Struct({ slot: StudioSlot }),
		success: PrinterCommand,
	}),
	HttpApiEndpoint.post("setPrintSpeed", "/printer/control/speed", {
		payload: Schema.Struct({ level: SpeedLevel }),
		success: PrinterCommand,
	}),
	HttpApiEndpoint.post("setPrinterTemperature", "/printer/control/temperature", {
		payload: Schema.Struct({ heater: HeaterName, targetC: TargetC }),
		success: PrinterCommand,
	}),
	HttpApiEndpoint.post("startPrint", "/printer/start", {
		payload: Schema.Struct({ queueEntryId: QueueEntryId }),
		success: PrintStart,
	}),
	HttpApiEndpoint.get("getPrintStart", "/printer/start", {
		success: Schema.OptionFromNullOr(PrintStart),
	}),
	HttpApiEndpoint.get("getPlateClearance", "/printer/plate", {
		success: PlateClearance,
	}),
	HttpApiEndpoint.post("clearPlate", "/printer/plate/cleared", {
		success: PlateClearance,
	}),
	HttpApiEndpoint.post("undoPlateClear", "/printer/plate/not-cleared", {
		success: PlateClearance,
	}),
)

// Changes to Bambu Studio's own setup, made through the Studio driver: its user filament presets and the filament each AMS slot holds.
const StudioGroup = HttpApiGroup.make("studio").add(
	HttpApiEndpoint.post("importStudioPresets", "/studio/presets/import", {
		success: StudioJob,
	}),
	HttpApiEndpoint.post("deleteStudioPresets", "/studio/presets/delete", {
		payload: Schema.Struct({ names: Schema.NonEmptyArray(Schema.String) }),
		success: StudioJob,
	}),
	HttpApiEndpoint.post("setStudioSlot", "/studio/slots", {
		payload: SetStudioSlotInput,
		success: StudioJob,
	}),
	HttpApiEndpoint.get("listStudioSlotWrites", "/studio/slots", {
		success: Schema.Array(StudioJob),
	}),
	HttpApiEndpoint.get("getStudioJob", "/studio/job", {
		success: Schema.OptionFromNullOr(StudioJob),
	}),
	HttpApiEndpoint.get("listStudioPresets", "/studio/presets", {
		success: StudioPresets,
	}),
	HttpApiEndpoint.get("getPresetSyncStatus", "/studio/presets/sync", {
		success: Schema.OptionFromNullOr(PresetSyncStatus),
	}),
	HttpApiEndpoint.post("syncPresetsNow", "/studio/presets/sync", {
		success: Schema.OptionFromNullOr(PresetSyncStatus),
	}),
	HttpApiEndpoint.get("listFailures", "/failures", {
		query: {
			limit: Schema.optional(
				Schema.NumberFromString.check(
					Schema.isInt(),
					Schema.isBetween({ minimum: 1, maximum: 200 }),
				),
			),
		},
		success: Schema.Array(FailureRecord),
	}),
)

// The Studio driver fetches the preset bundle spooled built for an import with a signed link and no key.
const PresetBundlesGroup = HttpApiGroup.make("presetBundles").add(
	HttpApiEndpoint.get("getPresetBundle", "/preset-bundles/:id/spooled.bbsflmt", {
		params: { id: Schema.String },
		query: { expires: Schema.NumberFromString, signature: Schema.String },
		success: SlicedFileBytes,
	}),
)

const PrintFileQuery = { expires: Schema.NumberFromString, signature: Schema.String }

// The Studio driver fetches a file to print with a signed link and no key. A wrong or old signature answers as a missing file. A link ends in the plate's name, which only names the download, so Studio and the printer show it.
export const PrintFilesGroup = HttpApiGroup.make("printFiles").add(
	HttpApiEndpoint.get("getPrintFile", "/print-files/:id", {
		params: { id: SlicedFileId },
		query: PrintFileQuery,
		success: SlicedFileBytes,
	}),
	HttpApiEndpoint.get("getNamedPrintFile", "/print-files/:id/:name", {
		params: { id: SlicedFileId, name: Schema.String },
		query: PrintFileQuery,
		success: SlicedFileBytes,
	}),
)

// One multipart part per picture, which a browser shows as video in an img and a script can read part by part.
const CameraVideo = Schema.Uint8Array.pipe(
	HttpApiSchema.asUint8Array({ contentType: "multipart/x-mixed-replace" }),
)

// The pictures are fetched with the caller's own key, so the printer's access code never leaves the server.
const CameraGroup = HttpApiGroup.make("camera").add(
	HttpApiEndpoint.get("takeCameraStill", "/camera/still", {
		success: PictureBytes,
	}),
	HttpApiEndpoint.get("watchCamera", "/camera/live", {
		success: CameraVideo,
	}),
)

// Alerts are for the owner's phone, so they have no MCP tools.
const AlertsGroup = HttpApiGroup.make("alerts").add(
	HttpApiEndpoint.get("getAlertOverview", "/alerts", {
		success: AlertOverview,
	}),
	HttpApiEndpoint.patch("updateAlertSettings", "/alerts/settings", {
		payload: UpdateAlertSettingsChanges,
		success: AlertSettings,
	}),
	HttpApiEndpoint.post("registerAlertPhone", "/alerts/phones", {
		payload: RegisterAlertPhoneInput,
		success: AlertPhone,
	}),
	HttpApiEndpoint.delete("removeAlertPhone", "/alerts/phones/:id", {
		params: { id: AlertPhoneId },
		success: HttpApiSchema.NoContent,
	}),
	HttpApiEndpoint.post("sendTestAlert", "/alerts/phones/:id/test", {
		params: { id: AlertPhoneId },
		success: HttpApiSchema.NoContent,
	}),
)

const CompetitorsGroup = HttpApiGroup.make("competitors").add(
	HttpApiEndpoint.get("listCompetitorSnapshots", "/listings/:listingId/competitors", {
		params: ListCompetitorSnapshotsInput,
		success: Schema.Array(CompetitorSnapshot),
	}),
	HttpApiEndpoint.post("saveCompetitorSnapshot", "/listings/:listingId/competitors", {
		params: ListCompetitorSnapshotsInput,
		payload: SaveCompetitorSnapshotDetails,
		success: CompetitorSnapshot,
	}),
	HttpApiEndpoint.delete("deleteCompetitorSnapshot", "/competitors/:id", {
		params: DeleteCompetitorSnapshotInput,
		success: CompetitorSnapshot,
	}),
)

const AssistantsGroup = HttpApiGroup.make("assistants").add(
	HttpApiEndpoint.get("listAssistants", "/assistants", {
		success: Schema.Array(Assistant),
	}),
	HttpApiEndpoint.get("listAgentWrites", "/agent-writes", {
		query: ListAgentWritesInput,
		success: Schema.Array(AgentWrite),
	}),
)

export class Api extends HttpApi.make("api")
	.add(
		DesignsGroup,
		TasksGroup,
		ProductsGroup,
		FilamentsGroup,
		FilamentTestsGroup,
		SpoolsGroup,
		PrintJobsGroup,
		SettingsGroup,
		PlatformsGroup,
		ListingsGroup,
		OrdersGroup,
		StockGroup,
		PackagingGroup,
		ExpensesGroup,
		WorkshopItemsGroup,
		ShoppingGroup,
		ReportsGroup,
		PrinterSlotsGroup,
		NozzlesGroup,
		BedsGroup,
		FittedGroup,
		PlatesGroup,
		SlicedFilesGroup,
		ActionsGroup,
		PlateVersionsGroup,
		QueueGroup,
		PrinterGroup,
		PrintFilesGroup,
		StudioGroup,
		PresetBundlesGroup,
		CameraGroup,
		AlertsGroup,
		CompetitorsGroup,
		AssistantsGroup,
		UpkeepGroup,
	)
	.middleware(FailureResponses)
	.prefix("/api") {}
