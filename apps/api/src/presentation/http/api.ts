import { Schema } from "effect"
import { HttpApi, HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api"
import { AddListingImagesDetails } from "../../application/use-case/add-listing-images"
import { AddQueueEntryInput } from "../../application/use-case/add-queue-entry"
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
import { ListSpoolsInput } from "../../application/use-case/list-spools"
import { ListStockInput } from "../../application/use-case/list-stock"
import { ListStockMovementsInput } from "../../application/use-case/list-stock-movements"
import { ListTasksInput } from "../../application/use-case/list-tasks"
import { ListWorkshopItemsInput } from "../../application/use-case/list-workshop-items"
import { LoadSpoolChanges } from "../../application/use-case/load-spool"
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
import { UpdateTaskChanges } from "../../application/use-case/update-task"
import { UpdateWorkshopItemChanges } from "../../application/use-case/update-workshop-item"
import { Action, ActionId, ActionState } from "../../domain/models/action"
import { ActionCannotChange, ActionNotFound } from "../../domain/models/action-errors"
import { AgentWrite, Assistant } from "../../domain/models/agent-write"
import { AlertOverview } from "../../domain/models/alert-entry"
import { AlertPhone, AlertPhoneId } from "../../domain/models/alert-phone"
import { AlertPhoneNotFound } from "../../domain/models/alert-phone-not-found"
import { AlertSettings } from "../../domain/models/alert-settings"
import { AlertsNotSetUp } from "../../domain/models/alerts-not-set-up"
import { AnsweredPrintJob } from "../../domain/models/answered-print-job"
import { Bed } from "../../domain/models/bed"
import { BedNotFound } from "../../domain/models/bed-not-found"
import { BedRetired } from "../../domain/models/bed-retired"
import {
	CameraAccessRefused,
	CameraBusy,
	CameraDecoderMissing,
	CameraLost,
	CameraNotSetUp,
	CameraOff,
} from "../../domain/models/camera-errors"
import { CashTotal } from "../../domain/models/cash-total"
import { ColourNames } from "../../domain/models/colour-names"
import { CompetitorSnapshot } from "../../domain/models/competitor-snapshot"
import { CompetitorSnapshotNotFound } from "../../domain/models/competitor-snapshot-not-found"
import { DefectMustRemoveStock } from "../../domain/models/defect-must-remove-stock"
import { Design } from "../../domain/models/design"
import { DesignCosts } from "../../domain/models/design-costs"
import { DesignNotFound } from "../../domain/models/design-not-found"
import { DesignPictureNotFound } from "../../domain/models/design-picture-not-found"
import { DesignSize } from "../../domain/models/design-size"
import { DriverFailureRecord } from "../../domain/models/driver-failure-record"
import { DueDateSetByOrder } from "../../domain/models/due-date-set-by-order"
import { DuplicateBedKey } from "../../domain/models/duplicate-bed-key"
import { DuplicateDesignSlug } from "../../domain/models/duplicate-design-slug"
import { DuplicateFilamentKey } from "../../domain/models/duplicate-filament-key"
import { DuplicateNozzleKey } from "../../domain/models/duplicate-nozzle-key"
import { DuplicateNozzleSerial } from "../../domain/models/duplicate-nozzle-serial"
import { DuplicatePackagingItemName } from "../../domain/models/duplicate-packaging-item-name"
import { DuplicatePlateName } from "../../domain/models/duplicate-plate-name"
import { DuplicateProductSku } from "../../domain/models/duplicate-product-sku"
import { DuplicateStudioId } from "../../domain/models/duplicate-studio-id"
import { DuplicateWorkshopItemName } from "../../domain/models/duplicate-workshop-item-name"
import { Expense, ExpenseId } from "../../domain/models/expense"
import { ExpenseNotFound } from "../../domain/models/expense-not-found"
import { FeeRuleNotFound } from "../../domain/models/fee-rule-not-found"
import { Filament } from "../../domain/models/filament"
import { FilamentHasNoSettings } from "../../domain/models/filament-has-no-settings"
import { FilamentNotFound } from "../../domain/models/filament-not-found"
import { FilamentNotUsableOnBed } from "../../domain/models/filament-not-usable-on-bed"
import { FilamentTest, FilamentTestId } from "../../domain/models/filament-test"
import { FilamentTestNotFound } from "../../domain/models/filament-test-not-found"
import { Fitted } from "../../domain/models/fitted"
import { FittedPosition } from "../../domain/models/fitted-position"
import { LevelRequiresSupply } from "../../domain/models/level-requires-supply"
import { ListingId } from "../../domain/models/listing"
import { ListingDetail } from "../../domain/models/listing-detail"
import { ListingFileNotFound } from "../../domain/models/listing-file-not-found"
import { ListingImageId } from "../../domain/models/listing-image"
import { ListingImageNotFound } from "../../domain/models/listing-image-not-found"
import { ListingImageNotMade } from "../../domain/models/listing-image-not-made"
import { ListingImageOrderMismatch } from "../../domain/models/listing-image-order-mismatch"
import { ListingMismatch } from "../../domain/models/listing-mismatch"
import { ListingNotFound } from "../../domain/models/listing-not-found"
import { ListingNotLive } from "../../domain/models/listing-not-live"
import { ListingNotReady } from "../../domain/models/listing-not-ready"
import { ListingOfAnotherProduct } from "../../domain/models/listing-of-another-product"
import { LivePrinterStatus } from "../../domain/models/live-printer-status"
import { NetGramsBelowRemaining } from "../../domain/models/net-grams-below-remaining"
import { Nozzle } from "../../domain/models/nozzle"
import { NozzleDoesNotFit } from "../../domain/models/nozzle-does-not-fit"
import { NozzleNotFound } from "../../domain/models/nozzle-not-found"
import { NozzleRetired } from "../../domain/models/nozzle-retired"
import { OrderDetail, OrderId } from "../../domain/models/order"
import { OrderNotFound } from "../../domain/models/order-not-found"
import { OutputsRequireSuccessfulJob } from "../../domain/models/outputs-require-successful-job"
import { OwnPrints } from "../../domain/models/own-prints"
import { PackagingItem, ProductPackaging } from "../../domain/models/packaging"
import { PackagingItemNotFound } from "../../domain/models/packaging-item-not-found"
import { PictureTooLarge } from "../../domain/models/picture-too-large"
import { ListedPlate, PlateRecord } from "../../domain/models/plate"
import { PlateClearance, PlateNotMarkedCleared } from "../../domain/models/plate-clearance"
import { PlateHasPrintJobs } from "../../domain/models/plate-has-print-jobs"
import { PlateId } from "../../domain/models/plate-id"
import { PlateInUse } from "../../domain/models/plate-in-use"
import { PlateNotFound } from "../../domain/models/plate-not-found"
import { PlateNotReady } from "../../domain/models/plate-not-ready"
import { PlateSetQuantityMismatch } from "../../domain/models/plate-set-quantity-mismatch"
import { PlateVersion, PlateVersionId } from "../../domain/models/plate-version"
import { PlateVersionNotFound } from "../../domain/models/plate-version-not-found"
import { PlateVersionPictureNotFound } from "../../domain/models/plate-version-picture-not-found"
import { ListedPlatform, PlatformFee, PlatformKey } from "../../domain/models/platform"
import { PresetSyncStatus } from "../../domain/models/preset-sync"
import { PrintEndsBeforeStart } from "../../domain/models/print-ends-before-start"
import { PrintEvent } from "../../domain/models/print-event"
import { PrintJobDetail } from "../../domain/models/print-job"
import { PrintJobChanged } from "../../domain/models/print-job-changed"
import { CorrectedPrintJob, PrintJobEdit } from "../../domain/models/print-job-edit"
import { PrintJobId } from "../../domain/models/print-job-id"
import { PrintJobNotFound } from "../../domain/models/print-job-not-found"
import { PrintPhoto, PrintPhotoCount, PrintPhotoId } from "../../domain/models/print-photo"
import { PrintPhotoNotFound } from "../../domain/models/print-photo-not-found"
import { PrintQuestion } from "../../domain/models/print-question"
import { PrintQuestionAnswered } from "../../domain/models/print-question-answered"
import { PrintQuestionNotFound } from "../../domain/models/print-question-not-found"
import { PrintQuestionRefused } from "../../domain/models/print-question-refused"
import { PrintStart, PrintStartRefused } from "../../domain/models/print-start"
import { PrintStatistics } from "../../domain/models/print-statistics"
import {
	PrinterCommand,
	PrinterCommandNotAllowed,
	PrinterCommandWaiting,
	PrinterControlNotSetUp,
	PrinterControlStatus,
} from "../../domain/models/printer-command"
import { PrinterHistory } from "../../domain/models/printer-sample"
import { ListedPrinterSlot, PrinterSlot, SlotName } from "../../domain/models/printer-slot"
import { Product } from "../../domain/models/product"
import { ProductCostBreakdown } from "../../domain/models/product-cost"
import { ProductNotFound } from "../../domain/models/product-not-found"
import { CheckedQueueEntry, QueuedEntry, QueueEntryId } from "../../domain/models/queue-entry"
import { QueueEntryNotFound } from "../../domain/models/queue-entry-not-found"
import { ReorderForecast, ReorderSettings } from "../../domain/models/reorder"
import { SetResultLocked } from "../../domain/models/set-result-locked"
import { Settings } from "../../domain/models/settings"
import { SlicedFileId, SlicedFileInfo, StoredSlicedFile } from "../../domain/models/sliced-file"
import {
	SlicedFileNotFound,
	SlicedFileTooLarge,
	UnsupportedSlicedFile,
} from "../../domain/models/sliced-file-errors"
import { SlotMismatch } from "../../domain/models/slot-mismatch"
import { ListedSpool, Spool, SpoolId } from "../../domain/models/spool"
import { SpoolChange } from "../../domain/models/spool-change"
import { SpoolCharge } from "../../domain/models/spool-charge"
import {
	SpoolFileInvalid,
	SpoolImportPreview,
	SpoolImportResult,
} from "../../domain/models/spool-file"
import { SpoolNotFound } from "../../domain/models/spool-not-found"
import { CorrectedSpoolPurchase, PurchaseEffect } from "../../domain/models/spool-purchase"
import { SpoolPurchaseChanged } from "../../domain/models/spool-purchase-changed"
import { ProductStock, StockMovement } from "../../domain/models/stock"
import { StockAlreadyGone } from "../../domain/models/stock-already-gone"
import { StudioFilament } from "../../domain/models/studio-filament"
import {
	PresetBundleNotFound,
	StudioJob,
	StudioJobRefused,
	StudioJobWaiting,
	StudioPresets,
	StudioPresetsUnreadable,
	StudioSlot,
} from "../../domain/models/studio-job"
import { Task, TaskId } from "../../domain/models/task"
import { TaskInAnotherDesign } from "../../domain/models/task-in-another-design"
import { TaskNotFound } from "../../domain/models/task-not-found"
import { TemperatureOutsideLimits } from "../../domain/models/temperature-outside-limits"
import { TooManyPrintPhotos } from "../../domain/models/too-many-print-photos"
import { UnsupportedPicture } from "../../domain/models/unsupported-picture"
import {
	UpkeepLogEntry,
	UpkeepLogEntryId,
	UpkeepOverview,
	UpkeepTaskId,
} from "../../domain/models/upkeep"
import {
	UpkeepIntervalNeedsSource,
	UpkeepLogEntryNotFound,
	UpkeepOwnerMissing,
	UpkeepTaskNotFound,
} from "../../domain/models/upkeep-errors"
import { BedKey, FilamentKey, NozzleKey, Sku, Slug } from "../../domain/models/values"
import { WorkshopItem, WorkshopItemId } from "../../domain/models/workshop-item"
import { WorkshopItemNotFound } from "../../domain/models/workshop-item-not-found"
import { YearReport } from "../../domain/models/year-report"

// The server ignores the type a file claims, so one schema stands for a picture of any type.
const PictureBytes = Schema.Uint8Array.pipe(HttpApiSchema.asUint8Array({ contentType: "image/*" }))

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
		error: [
			DesignNotFound.pipe(HttpApiSchema.status(404)),
			DuplicateDesignSlug.pipe(HttpApiSchema.status(409)),
		],
	}),
	HttpApiEndpoint.get("getDesignPicture", "/designs/:slug/picture", {
		params: { slug: Slug },
		success: PictureBytes,
		error: [
			DesignNotFound.pipe(HttpApiSchema.status(404)),
			DesignPictureNotFound.pipe(HttpApiSchema.status(404)),
		],
	}),
	HttpApiEndpoint.put("putDesignPicture", "/designs/:slug/picture", {
		params: { slug: Slug },
		payload: PictureBytes,
		success: Design,
		error: [
			DesignNotFound.pipe(HttpApiSchema.status(404)),
			PictureTooLarge.pipe(HttpApiSchema.status(413)),
			UnsupportedPicture.pipe(HttpApiSchema.status(415)),
		],
	}),
	HttpApiEndpoint.delete("deleteDesignPicture", "/designs/:slug/picture", {
		params: { slug: Slug },
		success: Design,
		error: [
			DesignNotFound.pipe(HttpApiSchema.status(404)),
			DesignPictureNotFound.pipe(HttpApiSchema.status(404)),
		],
	}),
	HttpApiEndpoint.get("listDesignSizes", "/designs/:slug/sizes", {
		params: { slug: Slug },
		success: Schema.Array(DesignSize),
		error: DesignNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.put("setDesignSizes", "/designs/:slug/sizes", {
		params: { slug: Slug },
		payload: SetDesignSizesDetails,
		success: Schema.Array(DesignSize),
		error: DesignNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.get("getDesignCosts", "/designs/:slug/costs", {
		params: { slug: Slug },
		success: DesignCosts,
		error: DesignNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.get("listDesignCosts", "/design-costs", {
		success: Schema.Array(DesignCosts),
	}),
)

const TasksGroup = HttpApiGroup.make("tasks").add(
	HttpApiEndpoint.get("listTasks", "/tasks", {
		query: ListTasksInput,
		success: Schema.Array(Task),
		error: DesignNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("createTasks", "/tasks", {
		payload: CreateTasksInput,
		success: Schema.Array(Task).pipe(HttpApiSchema.status(201)),
		error: [
			DesignNotFound.pipe(HttpApiSchema.status(404)),
			PlateNotFound.pipe(HttpApiSchema.status(404)),
			TaskNotFound.pipe(HttpApiSchema.status(404)),
			TaskInAnotherDesign.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.patch("updateTask", "/tasks/:id", {
		params: { id: TaskId },
		payload: UpdateTaskChanges,
		success: Task,
		error: [
			TaskNotFound.pipe(HttpApiSchema.status(404)),
			DesignNotFound.pipe(HttpApiSchema.status(404)),
			PlateNotFound.pipe(HttpApiSchema.status(404)),
			TaskInAnotherDesign.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.post("completeTask", "/tasks/:id/complete", {
		params: { id: TaskId },
		success: Task,
		error: TaskNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("reopenTask", "/tasks/:id/reopen", {
		params: { id: TaskId },
		success: Task,
		error: TaskNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.delete("deleteTask", "/tasks/:id", {
		params: { id: TaskId },
		success: Task,
		error: TaskNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

const UpkeepGroup = HttpApiGroup.make("upkeep").add(
	HttpApiEndpoint.get("getUpkeep", "/upkeep", { success: UpkeepOverview }),
	HttpApiEndpoint.post("createUpkeepTask", "/upkeep/tasks", {
		payload: CreateUpkeepTaskInput,
		success: Schema.Struct({ id: UpkeepTaskId }).pipe(HttpApiSchema.status(201)),
		error: [
			NozzleNotFound.pipe(HttpApiSchema.status(404)),
			BedNotFound.pipe(HttpApiSchema.status(404)),
			UpkeepOwnerMissing.pipe(HttpApiSchema.status(422)),
			UpkeepIntervalNeedsSource.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.delete("deleteUpkeepTask", "/upkeep/tasks/:id", {
		params: { id: UpkeepTaskId },
		success: HttpApiSchema.NoContent,
		error: UpkeepTaskNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("markUpkeepDone", "/upkeep/tasks/:id/done", {
		params: { id: UpkeepTaskId },
		payload: OwnerUpkeepDonePayload,
		success: UpkeepLogEntry,
		error: UpkeepTaskNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.delete("deleteUpkeepLogEntry", "/upkeep/log/:id", {
		params: { id: UpkeepLogEntryId },
		success: HttpApiSchema.NoContent,
		error: UpkeepLogEntryNotFound.pipe(HttpApiSchema.status(404)),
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
	HttpApiEndpoint.patch("updateProduct", "/products/:sku", {
		params: { sku: Sku },
		payload: UpdateProductChanges,
		success: Product,
		error: [
			ProductNotFound.pipe(HttpApiSchema.status(404)),
			DuplicateProductSku.pipe(HttpApiSchema.status(409)),
		],
	}),
	HttpApiEndpoint.get("getProductCost", "/products/:sku/cost", {
		params: { sku: Sku },
		query: ProductCostRange,
		success: ProductCostBreakdown,
		error: ProductNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.put("setStockTarget", "/products/:sku/stock-target", {
		params: { sku: Sku },
		payload: SetStockTargetDetails,
		success: Product,
		error: ProductNotFound.pipe(HttpApiSchema.status(404)),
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
		error: [
			DuplicateFilamentKey.pipe(HttpApiSchema.status(409)),
			DuplicateStudioId.pipe(HttpApiSchema.status(409)),
			TemperatureOutsideLimits.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.patch("updateFilament", "/filaments/:key", {
		params: { key: FilamentKey },
		payload: UpdateFilamentChanges,
		success: Filament,
		error: [
			FilamentNotFound.pipe(HttpApiSchema.status(404)),
			TemperatureOutsideLimits.pipe(HttpApiSchema.status(422)),
		],
	}),
)

const FilamentTestsGroup = HttpApiGroup.make("filamentTests").add(
	HttpApiEndpoint.get("listFilamentTests", "/filament-tests", {
		query: ListFilamentTestsInput,
		success: Schema.Array(FilamentTest),
		error: FilamentNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("recordFilamentTest", "/filament-tests", {
		payload: RecordFilamentTestInput,
		success: FilamentTest.pipe(HttpApiSchema.status(201)),
		error: [
			FilamentNotFound.pipe(HttpApiSchema.status(404)),
			NozzleNotFound.pipe(HttpApiSchema.status(404)),
			BedNotFound.pipe(HttpApiSchema.status(404)),
			PrintJobNotFound.pipe(HttpApiSchema.status(404)),
			NozzleRetired.pipe(HttpApiSchema.status(409)),
			BedRetired.pipe(HttpApiSchema.status(409)),
			NozzleDoesNotFit.pipe(HttpApiSchema.status(409)),
			FilamentHasNoSettings.pipe(HttpApiSchema.status(422)),
			FilamentNotUsableOnBed.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.patch("updateFilamentTest", "/filament-tests/:id", {
		params: { id: FilamentTestId },
		payload: UpdateFilamentTestChanges,
		success: FilamentTest,
		error: [
			FilamentTestNotFound.pipe(HttpApiSchema.status(404)),
			PrintJobNotFound.pipe(HttpApiSchema.status(404)),
		],
	}),
	HttpApiEndpoint.delete("deleteFilamentTest", "/filament-tests/:id", {
		params: { id: FilamentTestId },
		success: FilamentTest,
		error: FilamentTestNotFound.pipe(HttpApiSchema.status(404)),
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
	HttpApiEndpoint.get("exportSpools", "/spools/export", {
		success: Schema.String.pipe(HttpApiSchema.asText({ contentType: "text/csv; charset=utf-8" })),
	}),
	HttpApiEndpoint.post("previewSpoolImport", "/spools/import/preview", {
		payload: PreviewSpoolImportInput,
		success: SpoolImportPreview,
		error: SpoolFileInvalid.pipe(HttpApiSchema.status(400)),
	}),
	HttpApiEndpoint.post("confirmSpoolImport", "/spools/import", {
		payload: ConfirmSpoolImportInput,
		success: SpoolImportResult,
		error: SpoolFileInvalid.pipe(HttpApiSchema.status(400)),
	}),
	HttpApiEndpoint.patch("adjustSpool", "/spools/:id", {
		params: { id: SpoolId },
		payload: AdjustSpoolChanges,
		success: Spool,
		error: SpoolNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.get("listSpoolChanges", "/spools/:id/changes", {
		params: { id: SpoolId },
		success: Schema.Array(SpoolChange),
		error: SpoolNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.patch("correctSpoolPurchase", "/spools/:id/purchase", {
		params: { id: SpoolId },
		payload: CorrectSpoolPurchaseChanges,
		success: CorrectedSpoolPurchase,
		error: [
			SpoolNotFound.pipe(HttpApiSchema.status(404)),
			SpoolPurchaseChanged.pipe(HttpApiSchema.status(409)),
			NetGramsBelowRemaining.pipe(HttpApiSchema.status(422)),
		],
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
		error: [
			SpoolNotFound.pipe(HttpApiSchema.status(404)),
			SpoolPurchaseChanged.pipe(HttpApiSchema.status(409)),
			NetGramsBelowRemaining.pipe(HttpApiSchema.status(422)),
		],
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
			NozzleNotFound.pipe(HttpApiSchema.status(404)),
			BedNotFound.pipe(HttpApiSchema.status(404)),
			NozzleDoesNotFit.pipe(HttpApiSchema.status(409)),
			OutputsRequireSuccessfulJob.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.patch("updatePrintJob", "/print-jobs/:id", {
		params: { id: PrintJobId },
		payload: UpdatePrintJobChanges,
		success: CorrectedPrintJob,
		error: [
			PrintJobNotFound.pipe(HttpApiSchema.status(404)),
			SpoolNotFound.pipe(HttpApiSchema.status(404)),
			NozzleNotFound.pipe(HttpApiSchema.status(404)),
			BedNotFound.pipe(HttpApiSchema.status(404)),
			NozzleDoesNotFit.pipe(HttpApiSchema.status(409)),
			PrintJobChanged.pipe(HttpApiSchema.status(409)),
			SetResultLocked.pipe(HttpApiSchema.status(409)),
			StockAlreadyGone.pipe(HttpApiSchema.status(409)),
			PrintEndsBeforeStart.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.get("listOpenPrintQuestions", "/print-questions", {
		success: Schema.Array(PrintQuestion),
	}),
	HttpApiEndpoint.get("getPrintQuestion", "/print-jobs/:id/question", {
		params: { id: PrintJobId },
		success: PrintQuestion,
		error: PrintQuestionNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("answerPrintQuestion", "/print-jobs/:id/question/answer", {
		params: { id: PrintJobId },
		payload: AnswerPrintQuestionChanges,
		success: AnsweredPrintJob,
		error: [
			PrintJobNotFound.pipe(HttpApiSchema.status(404)),
			PrintQuestionNotFound.pipe(HttpApiSchema.status(404)),
			PrintQuestionRefused.pipe(HttpApiSchema.status(403)),
			PrintQuestionAnswered.pipe(HttpApiSchema.status(409)),
			PrintJobChanged.pipe(HttpApiSchema.status(409)),
			SetResultLocked.pipe(HttpApiSchema.status(409)),
			StockAlreadyGone.pipe(HttpApiSchema.status(409)),
			SpoolNotFound.pipe(HttpApiSchema.status(404)),
			NozzleNotFound.pipe(HttpApiSchema.status(404)),
			BedNotFound.pipe(HttpApiSchema.status(404)),
			NozzleDoesNotFit.pipe(HttpApiSchema.status(409)),
			PrintEndsBeforeStart.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.get("listPrintJobEdits", "/print-jobs/:id/edits", {
		params: { id: PrintJobId },
		success: Schema.Array(PrintJobEdit),
		error: PrintJobNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.get("listPrintJobSpoolCharges", "/print-jobs/:id/spool-charges", {
		params: { id: PrintJobId },
		success: Schema.Array(SpoolCharge),
		error: PrintJobNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.get("listPrintPhotoCounts", "/print-photo-counts", {
		success: Schema.Array(PrintPhotoCount),
	}),
	HttpApiEndpoint.get("listPrintPhotos", "/print-jobs/:id/photos", {
		params: { id: PrintJobId },
		success: Schema.Array(PrintPhoto),
		error: PrintJobNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("addPrintPhoto", "/print-jobs/:id/photos", {
		params: { id: PrintJobId },
		payload: PictureBytes,
		success: PrintPhoto.pipe(HttpApiSchema.status(201)),
		error: [
			PrintJobNotFound.pipe(HttpApiSchema.status(404)),
			TooManyPrintPhotos.pipe(HttpApiSchema.status(409)),
			PictureTooLarge.pipe(HttpApiSchema.status(413)),
			UnsupportedPicture.pipe(HttpApiSchema.status(415)),
		],
	}),
	HttpApiEndpoint.get("getPrintPhoto", "/print-jobs/:id/photos/:photoId", {
		params: { id: PrintJobId, photoId: PrintPhotoId },
		success: PictureBytes,
		error: [
			PrintJobNotFound.pipe(HttpApiSchema.status(404)),
			PrintPhotoNotFound.pipe(HttpApiSchema.status(404)),
		],
	}),
	HttpApiEndpoint.delete("removePrintPhoto", "/print-jobs/:id/photos/:photoId", {
		params: { id: PrintJobId, photoId: PrintPhotoId },
		success: HttpApiSchema.NoContent,
		error: [
			PrintJobNotFound.pipe(HttpApiSchema.status(404)),
			PrintPhotoNotFound.pipe(HttpApiSchema.status(404)),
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
		error: ProductNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.get("getListing", "/listings/:id", {
		params: { id: ListingId },
		success: ListingDetail,
		error: ListingNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("createListing", "/listings", {
		payload: CreateListingInput,
		success: ListingDetail.pipe(HttpApiSchema.status(201)),
		error: [
			ProductNotFound.pipe(HttpApiSchema.status(404)),
			ListingNotFound.pipe(HttpApiSchema.status(404)),
			ListingOfAnotherProduct.pipe(HttpApiSchema.status(422)),
			ListingNotReady.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.patch("updateListing", "/listings/:id", {
		params: { id: ListingId },
		payload: UpdateListingChanges,
		success: ListingDetail,
		error: [
			ListingNotFound.pipe(HttpApiSchema.status(404)),
			ListingNotReady.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.post("copyListingContent", "/listings/:id/copy", {
		params: { id: ListingId },
		payload: CopyListingContentDetails,
		success: ListingDetail,
		error: [
			ListingNotFound.pipe(HttpApiSchema.status(404)),
			ListingOfAnotherProduct.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.post("markListingUpdated", "/listings/:id/shop-updated", {
		params: { id: ListingId },
		success: ListingDetail,
		error: [
			ListingNotFound.pipe(HttpApiSchema.status(404)),
			ListingNotLive.pipe(HttpApiSchema.status(409)),
		],
	}),
	HttpApiEndpoint.post("addListingImages", "/listings/:id/images", {
		params: { id: ListingId },
		payload: AddListingImagesDetails,
		success: ListingDetail.pipe(HttpApiSchema.status(201)),
		error: [
			ListingNotFound.pipe(HttpApiSchema.status(404)),
			ListingFileNotFound.pipe(HttpApiSchema.status(404)),
		],
	}),
	HttpApiEndpoint.put("reorderListingImages", "/listings/:id/images/order", {
		params: { id: ListingId },
		payload: ReorderListingImagesDetails,
		success: ListingDetail,
		error: [
			ListingNotFound.pipe(HttpApiSchema.status(404)),
			ListingImageOrderMismatch.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.patch("updateListingImage", "/listings/:id/images/:imageId", {
		params: { id: ListingId, imageId: ListingImageId },
		payload: UpdateListingImageChanges,
		success: ListingDetail,
		error: [
			ListingNotFound.pipe(HttpApiSchema.status(404)),
			ListingImageNotFound.pipe(HttpApiSchema.status(404)),
			ListingFileNotFound.pipe(HttpApiSchema.status(404)),
		],
	}),
	HttpApiEndpoint.delete("removeListingImage", "/listings/:id/images/:imageId", {
		params: { id: ListingId, imageId: ListingImageId },
		success: ListingDetail,
		error: [
			ListingNotFound.pipe(HttpApiSchema.status(404)),
			ListingImageNotFound.pipe(HttpApiSchema.status(404)),
		],
	}),
	HttpApiEndpoint.get("getListingImageFile", "/listings/:id/images/:imageId/file", {
		params: { id: ListingId, imageId: ListingImageId },
		success: PictureBytes,
		error: [
			ListingNotFound.pipe(HttpApiSchema.status(404)),
			ListingImageNotFound.pipe(HttpApiSchema.status(404)),
			ListingImageNotMade.pipe(HttpApiSchema.status(404)),
		],
	}),
	HttpApiEndpoint.put("putListingImageFile", "/listings/:id/images/:imageId/file", {
		params: { id: ListingId, imageId: ListingImageId },
		payload: PictureBytes,
		success: ListingDetail,
		error: [
			ListingNotFound.pipe(HttpApiSchema.status(404)),
			ListingImageNotFound.pipe(HttpApiSchema.status(404)),
			PictureTooLarge.pipe(HttpApiSchema.status(413)),
			UnsupportedPicture.pipe(HttpApiSchema.status(415)),
		],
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
	HttpApiEndpoint.patch("updateExpense", "/expenses/:id", {
		params: { id: ExpenseId },
		payload: UpdateExpenseChanges,
		success: Expense,
		error: ExpenseNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.delete("deleteExpense", "/expenses/:id", {
		params: { id: ExpenseId },
		success: Expense,
		error: ExpenseNotFound.pipe(HttpApiSchema.status(404)),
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
		error: [
			LevelRequiresSupply.pipe(HttpApiSchema.status(400)),
			ExpenseNotFound.pipe(HttpApiSchema.status(404)),
			DuplicateWorkshopItemName.pipe(HttpApiSchema.status(409)),
		],
	}),
	HttpApiEndpoint.patch("updateWorkshopItem", "/workshop-items/:id", {
		params: { id: WorkshopItemId },
		payload: UpdateWorkshopItemChanges,
		success: WorkshopItem,
		error: [
			LevelRequiresSupply.pipe(HttpApiSchema.status(400)),
			WorkshopItemNotFound.pipe(HttpApiSchema.status(404)),
			ExpenseNotFound.pipe(HttpApiSchema.status(404)),
			DuplicateWorkshopItemName.pipe(HttpApiSchema.status(409)),
		],
	}),
	HttpApiEndpoint.delete("deleteWorkshopItem", "/workshop-items/:id", {
		params: { id: WorkshopItemId },
		success: WorkshopItem,
		error: WorkshopItemNotFound.pipe(HttpApiSchema.status(404)),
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
		error: SpoolNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

const NozzlesGroup = HttpApiGroup.make("nozzles").add(
	HttpApiEndpoint.get("listNozzles", "/nozzles", {
		success: Schema.Array(Nozzle),
	}),
	HttpApiEndpoint.post("createNozzle", "/nozzles", {
		payload: CreateNozzleInput,
		success: Nozzle.pipe(HttpApiSchema.status(201)),
		error: [
			WorkshopItemNotFound.pipe(HttpApiSchema.status(404)),
			DuplicateNozzleKey.pipe(HttpApiSchema.status(409)),
			DuplicateNozzleSerial.pipe(HttpApiSchema.status(409)),
		],
	}),
	HttpApiEndpoint.patch("updateNozzle", "/nozzles/:key", {
		params: { key: NozzleKey },
		payload: UpdateNozzleChanges,
		success: Nozzle,
		error: [
			NozzleNotFound.pipe(HttpApiSchema.status(404)),
			WorkshopItemNotFound.pipe(HttpApiSchema.status(404)),
			DuplicateNozzleSerial.pipe(HttpApiSchema.status(409)),
		],
	}),
)

const BedsGroup = HttpApiGroup.make("beds").add(
	HttpApiEndpoint.get("listBeds", "/beds", {
		success: Schema.Array(Bed),
	}),
	HttpApiEndpoint.post("createBed", "/beds", {
		payload: CreateBedInput,
		success: Bed.pipe(HttpApiSchema.status(201)),
		error: [
			WorkshopItemNotFound.pipe(HttpApiSchema.status(404)),
			DuplicateBedKey.pipe(HttpApiSchema.status(409)),
		],
	}),
	HttpApiEndpoint.patch("updateBed", "/beds/:key", {
		params: { key: BedKey },
		payload: UpdateBedChanges,
		success: Bed,
		error: [
			BedNotFound.pipe(HttpApiSchema.status(404)),
			WorkshopItemNotFound.pipe(HttpApiSchema.status(404)),
		],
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
		error: [
			NozzleNotFound.pipe(HttpApiSchema.status(404)),
			BedNotFound.pipe(HttpApiSchema.status(404)),
			NozzleRetired.pipe(HttpApiSchema.status(409)),
			BedRetired.pipe(HttpApiSchema.status(409)),
			NozzleDoesNotFit.pipe(HttpApiSchema.status(409)),
		],
	}),
)

const PlatesGroup = HttpApiGroup.make("plates").add(
	HttpApiEndpoint.get("listPlates", "/plates", {
		query: ListPlatesInput,
		success: Schema.Array(ListedPlate),
		error: DesignNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("createPlate", "/plates", {
		payload: CreatePlateInput,
		success: PlateRecord.pipe(HttpApiSchema.status(201)),
		error: [
			DesignNotFound.pipe(HttpApiSchema.status(404)),
			ProductNotFound.pipe(HttpApiSchema.status(404)),
			FilamentNotFound.pipe(HttpApiSchema.status(404)),
			DuplicatePlateName.pipe(HttpApiSchema.status(409)),
			PlateSetQuantityMismatch.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.patch("updatePlate", "/plates/:id", {
		params: { id: PlateId },
		payload: UpdatePlateChanges,
		success: PlateRecord,
		error: [
			PlateNotFound.pipe(HttpApiSchema.status(404)),
			ProductNotFound.pipe(HttpApiSchema.status(404)),
			FilamentNotFound.pipe(HttpApiSchema.status(404)),
			DuplicatePlateName.pipe(HttpApiSchema.status(409)),
			PlateHasPrintJobs.pipe(HttpApiSchema.status(409)),
			PlateSetQuantityMismatch.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.delete("deletePlate", "/plates/:id", {
		params: { id: PlateId },
		success: PlateRecord,
		error: [
			PlateNotFound.pipe(HttpApiSchema.status(404)),
			PlateInUse.pipe(HttpApiSchema.status(409)),
		],
	}),
)

const SlicedFileBytes = Schema.Uint8Array.pipe(
	HttpApiSchema.asUint8Array({ contentType: "application/octet-stream" }),
)

const SlicedFilesGroup = HttpApiGroup.make("slicedFiles").add(
	HttpApiEndpoint.put("putPlateSlicedFile", "/plates/:id/sliced-file", {
		params: { id: PlateId },
		query: { filename: Schema.optionalKey(Schema.String) },
		payload: SlicedFileBytes,
		success: StoredSlicedFile,
		error: [
			PlateNotFound.pipe(HttpApiSchema.status(404)),
			SlicedFileTooLarge.pipe(HttpApiSchema.status(413)),
			UnsupportedSlicedFile.pipe(HttpApiSchema.status(415)),
		],
	}),
	HttpApiEndpoint.get("listPlateSlicedFiles", "/plates/:id/sliced-files", {
		params: { id: PlateId },
		success: Schema.Array(SlicedFileInfo),
		error: PlateNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.get("getSlicedFile", "/sliced-files/:id", {
		params: { id: SlicedFileId },
		success: SlicedFileBytes,
		error: SlicedFileNotFound.pipe(HttpApiSchema.status(404)),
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
		error: [
			ActionNotFound.pipe(HttpApiSchema.status(404)),
			ActionCannotChange.pipe(HttpApiSchema.status(409)),
		],
	}),
	HttpApiEndpoint.post("skipAction", "/actions/:id/skip", {
		params: { id: ActionId },
		success: Action,
		error: [
			ActionNotFound.pipe(HttpApiSchema.status(404)),
			ActionCannotChange.pipe(HttpApiSchema.status(409)),
		],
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
		error: PlateNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.get("getPlateVersionPicture", "/plate-versions/:id/picture", {
		params: { id: PlateVersionId },
		success: PictureBytes,
		error: [
			PlateVersionNotFound.pipe(HttpApiSchema.status(404)),
			PlateVersionPictureNotFound.pipe(HttpApiSchema.status(404)),
		],
	}),
	HttpApiEndpoint.put("putPlateVersionPicture", "/plate-versions/:id/picture", {
		params: { id: PlateVersionId },
		payload: PictureBytes,
		success: PlateVersion,
		error: [
			PlateVersionNotFound.pipe(HttpApiSchema.status(404)),
			PictureTooLarge.pipe(HttpApiSchema.status(413)),
			UnsupportedPicture.pipe(HttpApiSchema.status(415)),
		],
	}),
	HttpApiEndpoint.delete("deletePlateVersionPicture", "/plate-versions/:id/picture", {
		params: { id: PlateVersionId },
		success: PlateVersion,
		error: [
			PlateVersionNotFound.pipe(HttpApiSchema.status(404)),
			PlateVersionPictureNotFound.pipe(HttpApiSchema.status(404)),
		],
	}),
)

const QueueGroup = HttpApiGroup.make("queue").add(
	HttpApiEndpoint.get("listQueue", "/queue", {
		success: Schema.Array(QueuedEntry),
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
		error: [
			PlateNotFound.pipe(HttpApiSchema.status(404)),
			OrderNotFound.pipe(HttpApiSchema.status(404)),
			PlateNotReady.pipe(HttpApiSchema.status(409)),
			DueDateSetByOrder.pipe(HttpApiSchema.status(422)),
		],
	}),
	HttpApiEndpoint.patch("updateQueueEntry", "/queue/:id", {
		params: { id: QueueEntryId },
		payload: UpdateQueueEntryChanges,
		success: CheckedQueueEntry,
		error: [
			QueueEntryNotFound.pipe(HttpApiSchema.status(404)),
			DueDateSetByOrder.pipe(HttpApiSchema.status(422)),
		],
	}),
)

// A command the driver refused is not an error here. It comes back as a failed command, so the card can offer Retry.
const commandErrors = [
	PrinterControlNotSetUp.pipe(HttpApiSchema.status(503)),
	PrinterCommandWaiting.pipe(HttpApiSchema.status(409)),
	PrinterCommandNotAllowed.pipe(HttpApiSchema.status(409)),
]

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
		error: commandErrors,
	}),
	HttpApiEndpoint.post("resumePrint", "/printer/control/resume", {
		success: PrinterCommand,
		error: commandErrors,
	}),
	HttpApiEndpoint.post("stopPrint", "/printer/control/stop", {
		success: PrinterCommand,
		error: commandErrors,
	}),
	HttpApiEndpoint.post("startPrint", "/printer/start", {
		payload: Schema.Struct({ queueEntryId: QueueEntryId }),
		success: PrintStart,
		error: [
			PrinterControlNotSetUp.pipe(HttpApiSchema.status(503)),
			PrintStartRefused.pipe(HttpApiSchema.status(409)),
			QueueEntryNotFound.pipe(HttpApiSchema.status(404)),
		],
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
		error: PlateNotMarkedCleared.pipe(HttpApiSchema.status(409)),
	}),
)

const studioJobErrors = [
	PrinterControlNotSetUp.pipe(HttpApiSchema.status(503)),
	StudioJobWaiting.pipe(HttpApiSchema.status(409)),
	StudioJobRefused.pipe(HttpApiSchema.status(409)),
]

// Changes to Bambu Studio's own setup, made through the Studio driver: its user filament presets and the filament each AMS slot holds.
const StudioGroup = HttpApiGroup.make("studio").add(
	HttpApiEndpoint.post("importStudioPresets", "/studio/presets/import", {
		success: StudioJob,
		error: studioJobErrors,
	}),
	HttpApiEndpoint.post("deleteStudioPresets", "/studio/presets/delete", {
		payload: Schema.Struct({ names: Schema.NonEmptyArray(Schema.String) }),
		success: StudioJob,
		error: studioJobErrors,
	}),
	HttpApiEndpoint.post("setStudioSlot", "/studio/slots", {
		payload: Schema.Struct({ slot: StudioSlot, preset: Schema.String }),
		success: StudioJob,
		error: studioJobErrors,
	}),
	HttpApiEndpoint.get("getStudioJob", "/studio/job", {
		success: Schema.OptionFromNullOr(StudioJob),
	}),
	HttpApiEndpoint.get("listStudioPresets", "/studio/presets", {
		success: StudioPresets,
		error: [
			PrinterControlNotSetUp.pipe(HttpApiSchema.status(503)),
			StudioPresetsUnreadable.pipe(HttpApiSchema.status(502)),
		],
	}),
	HttpApiEndpoint.get("getPresetSyncStatus", "/studio/presets/sync", {
		success: Schema.OptionFromNullOr(PresetSyncStatus),
	}),
	HttpApiEndpoint.post("syncPresetsNow", "/studio/presets/sync", {
		success: Schema.OptionFromNullOr(PresetSyncStatus),
	}),
	HttpApiEndpoint.get("listDriverFailures", "/studio/failures", {
		query: {
			limit: Schema.optional(
				Schema.NumberFromString.check(
					Schema.isInt(),
					Schema.isBetween({ minimum: 1, maximum: 200 }),
				),
			),
		},
		success: Schema.Array(DriverFailureRecord),
	}),
)

// The Studio driver fetches the preset bundle spooled built for an import with a signed link and no key.
const PresetBundlesGroup = HttpApiGroup.make("presetBundles").add(
	HttpApiEndpoint.get("getPresetBundle", "/preset-bundles/:id/spooled.bbsflmt", {
		params: { id: Schema.String },
		query: { expires: Schema.NumberFromString, signature: Schema.String },
		success: SlicedFileBytes,
		error: PresetBundleNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

// The Studio driver fetches a file to print with a signed link and no key. A wrong or old signature answers as a missing file.
const PrintFilesGroup = HttpApiGroup.make("printFiles").add(
	HttpApiEndpoint.get("getPrintFile", "/print-files/:id", {
		params: { id: SlicedFileId },
		query: { expires: Schema.NumberFromString, signature: Schema.String },
		success: SlicedFileBytes,
		error: SlicedFileNotFound.pipe(HttpApiSchema.status(404)),
	}),
)

// One multipart part per picture, which a browser shows as video in an img and a script can read part by part.
const CameraVideo = Schema.Uint8Array.pipe(
	HttpApiSchema.asUint8Array({ contentType: "multipart/x-mixed-replace" }),
)

const cameraErrors = [
	CameraOff.pipe(HttpApiSchema.status(503)),
	CameraBusy.pipe(HttpApiSchema.status(503)),
	CameraAccessRefused.pipe(HttpApiSchema.status(502)),
	CameraLost.pipe(HttpApiSchema.status(502)),
	CameraDecoderMissing.pipe(HttpApiSchema.status(500)),
	CameraNotSetUp.pipe(HttpApiSchema.status(404)),
]

// The pictures are fetched with the caller's own key, so the printer's access code never leaves the server.
const CameraGroup = HttpApiGroup.make("camera").add(
	HttpApiEndpoint.get("takeCameraStill", "/camera/still", {
		success: PictureBytes,
		error: cameraErrors,
	}),
	HttpApiEndpoint.get("watchCamera", "/camera/live", {
		success: CameraVideo,
		error: cameraErrors,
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
		error: AlertsNotSetUp.pipe(HttpApiSchema.status(409)),
	}),
	HttpApiEndpoint.delete("removeAlertPhone", "/alerts/phones/:id", {
		params: { id: AlertPhoneId },
		success: HttpApiSchema.NoContent,
	}),
	HttpApiEndpoint.post("sendTestAlert", "/alerts/phones/:id/test", {
		params: { id: AlertPhoneId },
		success: HttpApiSchema.NoContent,
		error: [
			AlertPhoneNotFound.pipe(HttpApiSchema.status(404)),
			AlertsNotSetUp.pipe(HttpApiSchema.status(409)),
		],
	}),
)

const CompetitorsGroup = HttpApiGroup.make("competitors").add(
	HttpApiEndpoint.get("listCompetitorSnapshots", "/listings/:listingId/competitors", {
		params: ListCompetitorSnapshotsInput,
		success: Schema.Array(CompetitorSnapshot),
		error: ListingNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.post("saveCompetitorSnapshot", "/listings/:listingId/competitors", {
		params: ListCompetitorSnapshotsInput,
		payload: SaveCompetitorSnapshotDetails,
		success: CompetitorSnapshot,
		error: ListingNotFound.pipe(HttpApiSchema.status(404)),
	}),
	HttpApiEndpoint.delete("deleteCompetitorSnapshot", "/competitors/:id", {
		params: DeleteCompetitorSnapshotInput,
		success: CompetitorSnapshot,
		error: CompetitorSnapshotNotFound.pipe(HttpApiSchema.status(404)),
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
	.prefix("/api") {}
