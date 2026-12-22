import { Schema } from "effect"
import { DbError } from "../repositories/db-error"
import { ActionCannotChange, ActionNotFound } from "./action-errors"
import { AlertPhoneNotFound } from "./alert-phone-not-found"
import { AlertsNotSetUp } from "./alerts-not-set-up"
import { ApiKeyNotFound } from "./api-key-not-found"
import { BedNotFound } from "./bed-not-found"
import { BedRetired } from "./bed-retired"
import {
	CameraAccessRefused,
	CameraBusy,
	CameraDecoderMissing,
	CameraLost,
	CameraNotSetUp,
	CameraOff,
} from "./camera-errors"
import { CompetitorSnapshotNotFound } from "./competitor-snapshot-not-found"
import { DefectMustRemoveStock } from "./defect-must-remove-stock"
import { DesignNotFound } from "./design-not-found"
import { DesignPictureNotFound } from "./design-picture-not-found"
import { DesignRenderNotFound } from "./design-render-not-found"
import { DriverFailed } from "./driver-failure"
import { DueDateSetByOrder } from "./due-date-set-by-order"
import { DuplicateApiKeyName } from "./duplicate-api-key-name"
import { DuplicateBedKey } from "./duplicate-bed-key"
import { DuplicateDesignSlug } from "./duplicate-design-slug"
import { DuplicateFilamentKey } from "./duplicate-filament-key"
import { DuplicateNozzleKey } from "./duplicate-nozzle-key"
import { DuplicateNozzleSerial } from "./duplicate-nozzle-serial"
import { DuplicatePackagingItemName } from "./duplicate-packaging-item-name"
import { DuplicatePlateName } from "./duplicate-plate-name"
import { DuplicateProductSku } from "./duplicate-product-sku"
import { DuplicateStudioId } from "./duplicate-studio-id"
import { DuplicateWorkshopItemName } from "./duplicate-workshop-item-name"
import { ExpenseNotFound } from "./expense-not-found"
import type { Failing } from "./failure"
import { FeeRuleNotFound } from "./fee-rule-not-found"
import { FilamentHasNoSettings } from "./filament-has-no-settings"
import { FilamentNotFound } from "./filament-not-found"
import { FilamentNotUsableOnBed } from "./filament-not-usable-on-bed"
import { FilamentTestNotFound } from "./filament-test-not-found"
import { LevelRequiresSupply } from "./level-requires-supply"
import { ListingFileNotFound } from "./listing-file-not-found"
import { ListingImageNotFound } from "./listing-image-not-found"
import { ListingImageNotMade } from "./listing-image-not-made"
import { ListingImageOrderMismatch } from "./listing-image-order-mismatch"
import { ListingMismatch } from "./listing-mismatch"
import { ListingNotFound } from "./listing-not-found"
import { ListingNotLive } from "./listing-not-live"
import { ListingNotReady } from "./listing-not-ready"
import { ListingOfAnotherProduct } from "./listing-of-another-product"
import { NetGramsBelowRemaining } from "./net-grams-below-remaining"
import { NozzleDoesNotFit } from "./nozzle-does-not-fit"
import { NozzleNotFound } from "./nozzle-not-found"
import { NozzleRetired } from "./nozzle-retired"
import { OrderNotFound } from "./order-not-found"
import { OutputsRequireSuccessfulJob } from "./outputs-require-successful-job"
import { PackagingItemNotFound } from "./packaging-item-not-found"
import { PictureFileUnreadable } from "./picture-file-unreadable"
import { PictureTooLarge } from "./picture-too-large"
import { PlateNotMarkedCleared } from "./plate-clearance"
import { PlateHasPrintJobs } from "./plate-has-print-jobs"
import { PlateInUse } from "./plate-in-use"
import { PlateNotFound } from "./plate-not-found"
import { PlateNotReady } from "./plate-not-ready"
import { PlateObjectsUnavailable, SkipNotAllowed } from "./plate-objects"
import { PlatePictureNotFound } from "./plate-picture-not-found"
import { PlateSetQuantityMismatch } from "./plate-set-quantity-mismatch"
import { PlateVersionHasNoFile } from "./plate-version-has-no-file"
import { PlateVersionNotFound } from "./plate-version-not-found"
import { PlateVersionPictureNotFound } from "./plate-version-picture-not-found"
import { PrintEndsBeforeStart } from "./print-ends-before-start"
import { PrintJobChanged } from "./print-job-changed"
import { PrintJobNotFound } from "./print-job-not-found"
import { PrintOfAnotherPlate } from "./print-of-another-plate"
import { PrintPhotoNotFound } from "./print-photo-not-found"
import { PrintQuestionAnswered } from "./print-question-answered"
import { PrintQuestionNotFound } from "./print-question-not-found"
import { PrintQuestionRefused } from "./print-question-refused"
import { PrintStartRefused } from "./print-start"
import {
	PrinterCommandNotAllowed,
	PrinterCommandWaiting,
	PrinterControlNotSetUp,
} from "./printer-command"
import { ProductNotFound } from "./product-not-found"
import { QueueEntryNotFound } from "./queue-entry-not-found"
import { SetResultLocked } from "./set-result-locked"
import {
	ShoppingItemAlreadyNeeded,
	ShoppingItemNotFound,
	ShoppingItemSettled,
} from "./shopping-item-errors"
import {
	SlicedFileHasNoModel,
	SlicedFileNotFound,
	SlicedFileTooLarge,
	UnsupportedSlicedFile,
} from "./sliced-file-errors"
import { SpoolFileInvalid } from "./spool-file"
import { SpoolNotFound } from "./spool-not-found"
import { SpoolPurchaseChanged } from "./spool-purchase-changed"
import { StockAlreadyGone } from "./stock-already-gone"
import {
	PresetBundleNotFound,
	StudioJobRefused,
	StudioJobWaiting,
	StudioPresetsUnreadable,
} from "./studio-job"
import { TaskInAnotherDesign } from "./task-in-another-design"
import { TaskNotFound } from "./task-not-found"
import { TemperatureOutsideLimits } from "./temperature-outside-limits"
import { TooManyPrintPhotos } from "./too-many-print-photos"
import { UnsupportedPicture } from "./unsupported-picture"
import {
	UpkeepIntervalNeedsSource,
	UpkeepLogEntryNotFound,
	UpkeepOwnerMissing,
	UpkeepTaskNotFound,
} from "./upkeep-errors"
import { WorkshopItemNotFound } from "./workshop-item-not-found"

const sample = <S extends Schema.Codec<Failing, unknown>>(schema: S, tag: string, fields: object) =>
	Schema.decodeUnknownSync(Schema.toCodecJson(schema))({ _tag: tag, ...fields })

// One error of every kind spooled answers with, for the tests at each boundary: HTTP, MCP and the web client's decode.
export const failureSamples: ReadonlyArray<Failing> = [
	sample(ActionNotFound, "ActionNotFound", { id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10" }),
	sample(ActionCannotChange, "ActionCannotChange", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		state: "done",
		change: "retry",
	}),
	sample(AlertPhoneNotFound, "AlertPhoneNotFound", { id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10" }),
	sample(AlertsNotSetUp, "AlertsNotSetUp", {}),
	sample(ApiKeyNotFound, "ApiKeyNotFound", { name: "moss" }),
	sample(BedNotFound, "BedNotFound", { key: "textured-pei" }),
	sample(BedRetired, "BedRetired", { key: "textured-pei" }),
	sample(CameraOff, "CameraOff", {}),
	sample(CameraBusy, "CameraBusy", {}),
	sample(CameraAccessRefused, "CameraAccessRefused", {}),
	sample(CameraDecoderMissing, "CameraDecoderMissing", {}),
	sample(CameraNotSetUp, "CameraNotSetUp", {}),
	sample(CameraLost, "CameraLost", { reason: "something went wrong" }),
	sample(CompetitorSnapshotNotFound, "CompetitorSnapshotNotFound", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(DefectMustRemoveStock, "DefectMustRemoveStock", { quantity: 3 }),
	sample(DesignNotFound, "DesignNotFound", { slug: "shrimp-hotel" }),
	sample(DesignPictureNotFound, "DesignPictureNotFound", { slug: "shrimp-hotel" }),
	sample(DesignRenderNotFound, "DesignRenderNotFound", {
		slug: "shrimp-hotel",
		renderId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(DueDateSetByOrder, "DueDateSetByOrder", {
		orderId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(DuplicateApiKeyName, "DuplicateApiKeyName", { name: "moss" }),
	sample(DuplicateBedKey, "DuplicateBedKey", { key: "textured-pei" }),
	sample(DuplicateDesignSlug, "DuplicateDesignSlug", { slug: "shrimp-hotel" }),
	sample(DuplicateFilamentKey, "DuplicateFilamentKey", { key: "elegoo-petg-black" }),
	sample(DuplicateNozzleKey, "DuplicateNozzleKey", { key: "hardened-04" }),
	sample(DuplicateNozzleSerial, "DuplicateNozzleSerial", { serial: "SN-1234" }),
	sample(DuplicatePackagingItemName, "DuplicatePackagingItemName", { name: "Shrimp hotel" }),
	sample(DuplicatePlateName, "DuplicatePlateName", {
		designSlug: "shrimp-hotel",
		name: "Shrimp hotel",
	}),
	sample(DuplicateProductSku, "DuplicateProductSku", { sku: "SHRIMP-HOTEL-S" }),
	sample(DuplicateStudioId, "DuplicateStudioId", {
		key: "elegoo-petg-black",
		studioId: "P3a9c0e1",
		takenBy: "elegoo-petg-white",
	}),
	sample(DuplicateWorkshopItemName, "DuplicateWorkshopItemName", { name: "Shrimp hotel" }),
	sample(ExpenseNotFound, "ExpenseNotFound", { id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10" }),
	sample(FeeRuleNotFound, "FeeRuleNotFound", { platform: "minne", orderedOn: "2026-12-03" }),
	sample(FilamentHasNoSettings, "FilamentHasNoSettings", {
		key: "elegoo-petg-black",
		diameterMm: 0.4,
	}),
	sample(FilamentNotFound, "FilamentNotFound", { key: "elegoo-petg-black" }),
	sample(FilamentNotUsableOnBed, "FilamentNotUsableOnBed", {
		key: "elegoo-petg-black",
		bedType: "Cool Plate",
	}),
	sample(FilamentTestNotFound, "FilamentTestNotFound", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(LevelRequiresSupply, "LevelRequiresSupply", { kind: "tool" }),
	sample(ListingFileNotFound, "ListingFileNotFound", {
		fileId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		sku: "SHRIMP-HOTEL-S",
	}),
	sample(ListingImageNotFound, "ListingImageNotFound", {
		listingId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		imageId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(ListingImageNotMade, "ListingImageNotMade", {
		imageId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(ListingImageOrderMismatch, "ListingImageOrderMismatch", {
		listingId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(ListingMismatch, "ListingMismatch", {
		listingId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		sku: "SHRIMP-HOTEL-S",
		platform: "minne",
	}),
	sample(ListingNotFound, "ListingNotFound", { id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10" }),
	sample(ListingNotLive, "ListingNotLive", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		status: "draft",
	}),
	sample(ListingNotReady, "ListingNotReady", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		findings: [],
	}),
	sample(ListingOfAnotherProduct, "ListingOfAnotherProduct", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		sku: "SHRIMP-HOTEL-S",
		wantedSku: "SHRIMP-HOTEL-S",
	}),
	sample(NetGramsBelowRemaining, "NetGramsBelowRemaining", { netGrams: 1000, remainingGrams: 400 }),
	sample(NozzleDoesNotFit, "NozzleDoesNotFit", {
		key: "hardened-04",
		position: "left-nozzle",
		fits: "right",
	}),
	sample(NozzleNotFound, "NozzleNotFound", { key: "hardened-04" }),
	sample(NozzleRetired, "NozzleRetired", { key: "hardened-04" }),
	sample(OrderNotFound, "OrderNotFound", { id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10" }),
	sample(OutputsRequireSuccessfulJob, "OutputsRequireSuccessfulJob", { outcome: "failed" }),
	sample(PackagingItemNotFound, "PackagingItemNotFound", { name: "Shrimp hotel" }),
	sample(PictureFileUnreadable, "PictureFileUnreadable", { path: "/home/me/renders/front.png" }),
	sample(PictureTooLarge, "PictureTooLarge", { maxBytes: 8000000 }),
	sample(PlateNotMarkedCleared, "PlateNotMarkedCleared", {}),
	sample(PlateHasPrintJobs, "PlateHasPrintJobs", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		name: "Shrimp hotel",
	}),
	sample(PlateInUse, "PlateInUse", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		name: "Plate 1",
		usedBy: "print_job",
	}),
	sample(PlateNotFound, "PlateNotFound", { id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10" }),
	sample(PlateNotReady, "PlateNotReady", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		name: "Shrimp hotel",
		checks: [],
	}),
	sample(PlateSetQuantityMismatch, "PlateSetQuantityMismatch", {
		sku: "SHRIMP-HOTEL-S",
		quantity: 2,
		plateName: "Shrimp hotel",
		plateQuantity: 2,
	}),
	sample(PlateVersionHasNoFile, "PlateVersionHasNoFile", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		number: 1,
	}),
	sample(PlateVersionNotFound, "PlateVersionNotFound", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(PlatePictureNotFound, "PlatePictureNotFound", {
		plateId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(PlateVersionPictureNotFound, "PlateVersionPictureNotFound", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(PrintEndsBeforeStart, "PrintEndsBeforeStart", {
		startedAt: "2026-12-03T10:00:00.000Z",
		finishedAt: "2026-12-03T09:00:00.000Z",
	}),
	sample(PrintJobChanged, "PrintJobChanged", { id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10" }),
	sample(PrintJobNotFound, "PrintJobNotFound", { id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10" }),
	sample(PrintOfAnotherPlate, "PrintOfAnotherPlate", {
		printJobId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		versionId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(PrintPhotoNotFound, "PrintPhotoNotFound", {
		printJobId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		photoId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(PrintQuestionAnswered, "PrintQuestionAnswered", {
		question: {
			printJobId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
			askedAt: "2026-12-03T10:00:00.000Z",
			answer: null,
			answeredAt: null,
			answeredBy: null,
		},
	}),
	sample(PrintQuestionNotFound, "PrintQuestionNotFound", {
		printJobId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(PrintQuestionRefused, "PrintQuestionRefused", {
		printJobId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(PrintStartRefused, "PrintStartRefused", { reason: "something went wrong" }),
	sample(PrinterControlNotSetUp, "PrinterControlNotSetUp", {}),
	sample(PrinterCommandWaiting, "PrinterCommandWaiting", {}),
	sample(PrinterCommandNotAllowed, "PrinterCommandNotAllowed", { reason: "something went wrong" }),
	sample(PlateObjectsUnavailable, "PlateObjectsUnavailable", { reason: "no print is running" }),
	sample(SkipNotAllowed, "SkipNotAllowed", { reason: "something went wrong" }),
	sample(ProductNotFound, "ProductNotFound", { sku: "SHRIMP-HOTEL-S" }),
	sample(QueueEntryNotFound, "QueueEntryNotFound", { id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10" }),
	sample(SetResultLocked, "SetResultLocked", { productSkus: ["SHRIMP-HOTEL-S"] }),
	sample(SlicedFileTooLarge, "SlicedFileTooLarge", { maxBytes: 80000000 }),
	sample(UnsupportedSlicedFile, "UnsupportedSlicedFile", { reason: "something went wrong" }),
	sample(SlicedFileHasNoModel, "SlicedFileHasNoModel", {
		reason: "it has no objects on its build plate",
	}),
	sample(SlicedFileNotFound, "SlicedFileNotFound", { id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10" }),
	sample(SpoolFileInvalid, "SpoolFileInvalid", { reason: "something went wrong" }),
	sample(SpoolNotFound, "SpoolNotFound", { id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10" }),
	sample(SpoolPurchaseChanged, "SpoolPurchaseChanged", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		current: { shop: "Amazon", purchasedOn: "2026-12-01", priceYen: 2500, netGrams: 1000 },
	}),
	sample(StockAlreadyGone, "StockAlreadyGone", { shortages: [] }),
	sample(StudioJobWaiting, "StudioJobWaiting", {}),
	sample(StudioJobRefused, "StudioJobRefused", { reason: "something went wrong" }),
	sample(StudioPresetsUnreadable, "StudioPresetsUnreadable", {
		error: {
			kind: "DriverUnreachable",
			message: "The Studio driver is not reachable",
			retry: "safe",
			fix: "Check that the Mac is awake",
			detail: { cause: "connection refused" },
		},
	}),
	sample(PresetBundleNotFound, "PresetBundleNotFound", { id: "bundle-1" }),
	sample(TaskInAnotherDesign, "TaskInAnotherDesign", {
		beforeTaskId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(TaskNotFound, "TaskNotFound", { id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10" }),
	sample(TemperatureOutsideLimits, "TemperatureOutsideLimits", {
		key: "elegoo-petg-black",
		setting: "nozzleTemperatureC",
		settingFor: "0.4 mm",
		temperatureC: 300,
		limit: "nozzleMaxC",
		limitC: 270,
	}),
	sample(ShoppingItemNotFound, "ShoppingItemNotFound", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(ShoppingItemAlreadyNeeded, "ShoppingItemAlreadyNeeded", { name: "Cable ties" }),
	sample(ShoppingItemSettled, "ShoppingItemSettled", { name: "Cable ties", state: "bought" }),
	sample(TooManyPrintPhotos, "TooManyPrintPhotos", {
		printJobId: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
		maxPhotos: 6,
	}),
	sample(UnsupportedPicture, "UnsupportedPicture", { supported: ["image/png"] }),
	sample(UpkeepTaskNotFound, "UpkeepTaskNotFound", { id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10" }),
	sample(UpkeepLogEntryNotFound, "UpkeepLogEntryNotFound", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	sample(UpkeepIntervalNeedsSource, "UpkeepIntervalNeedsSource", {}),
	sample(UpkeepOwnerMissing, "UpkeepOwnerMissing", { ownerKind: "nozzle" }),
	sample(WorkshopItemNotFound, "WorkshopItemNotFound", {
		id: "01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b10",
	}),
	new DbError({ cause: new Error("connection refused") }),
	new DriverFailed({
		failure: {
			kind: "DriverUnreachable",
			message: "The Studio driver is not reachable",
			retry: "safe",
			fix: "Check that the machine that runs the Studio driver is up and the driver runs on it",
			detail: { cause: "connection refused" },
		},
	}),
]
