import { Layer } from "effect"
import { ActionRepositoryLive } from "./action-repository"
import { AgentWriteRepositoryLive } from "./agent-write-repository"
import { AlertPhoneRepositoryLive } from "./alert-phone-repository"
import { AlertRepositoryLive } from "./alert-repository"
import { AlertSettingsRepositoryLive } from "./alert-settings-repository"
import { ApiKeyRepositoryLive } from "./api-key-repository"
import { BedRepositoryLive } from "./bed-repository"
import { CompetitorSnapshotRepositoryLive } from "./competitor-snapshot-repository"
import { DesignPictureRepositoryLive } from "./design-picture-repository"
import { DesignRenderRepositoryLive } from "./design-render-repository"
import { DesignRepositoryLive } from "./design-repository"
import { DesignSizeRepositoryLive } from "./design-size-repository"
import { ExpenseRepositoryLive } from "./expense-repository"
import { FailureRepositoryLive } from "./failure-repository"
import { FilamentRepositoryLive } from "./filament-repository"
import { FilamentTestRepositoryLive } from "./filament-test-repository"
import { FittedRepositoryLive } from "./fitted-repository"
import { ListingImageRepositoryLive } from "./listing-image-repository"
import { ListingRepositoryLive } from "./listing-repository"
import { NozzleRepositoryLive } from "./nozzle-repository"
import { OrderRepositoryLive } from "./order-repository"
import { PackagingRepositoryLive } from "./packaging-repository"
import { PlateClearanceRepositoryLive } from "./plate-clearance-repository"
import { PlateRepositoryLive } from "./plate-repository"
import { PlateVersionRepositoryLive } from "./plate-version-repository"
import { PlatformRepositoryLive } from "./platform-repository"
import { PlatformRuleRepositoryLive } from "./platform-rule-repository"
import { PrintJobEditRepositoryLive } from "./print-job-edit-repository"
import { PrintJobRepositoryLive } from "./print-job-repository"
import { PrintPhotoRepositoryLive } from "./print-photo-repository"
import { PrintQuestionRepositoryLive } from "./print-question-repository"
import { PrintReportRepositoryLive } from "./print-report-repository"
import { PrinterSampleRepositoryLive } from "./printer-sample-repository"
import { PrinterSlotRepositoryLive } from "./printer-slot-repository"
import { ProductRepositoryLive } from "./product-repository"
import { QueueRepositoryLive } from "./queue-repository"
import { ReorderSettingsRepositoryLive } from "./reorder-settings-repository"
import { RunFileRepositoryLive } from "./run-file-repository"
import { RunningPrintRepositoryLive } from "./running-print-repository"
import { SettingRepositoryLive } from "./setting-repository"
import { ShoppingItemRepositoryLive } from "./shopping-item-repository"
import { SlicedFileRepositoryLive } from "./sliced-file-repository"
import { SpoolChargeRepositoryLive } from "./spool-charge-repository"
import { SpoolRepositoryLive } from "./spool-repository"
import { StockRepositoryLive } from "./stock-repository"
import { TaskRepositoryLive } from "./task-repository"
import { TransactorLive } from "./transactor"
import { TrayProfileRepositoryLive } from "./tray-profile-repository"
import { UpkeepRepositoryLive } from "./upkeep-repository"
import { WorkshopItemRepositoryLive } from "./workshop-item-repository"

export const RepositoriesLive = Layer.mergeAll(
	AgentWriteRepositoryLive,
	ApiKeyRepositoryLive,
	DesignRepositoryLive,
	DesignPictureRepositoryLive,
	DesignRenderRepositoryLive,
	ActionRepositoryLive,
	SlicedFileRepositoryLive,
	RunFileRepositoryLive,
	PrintPhotoRepositoryLive,
	DesignSizeRepositoryLive,
	ProductRepositoryLive,
	FilamentRepositoryLive,
	FilamentTestRepositoryLive,
	SpoolRepositoryLive,
	SpoolChargeRepositoryLive,
	PrintJobRepositoryLive,
	PrintJobEditRepositoryLive,
	PrintQuestionRepositoryLive,
	SettingRepositoryLive,
	PlatformRepositoryLive,
	PlatformRuleRepositoryLive,
	ListingRepositoryLive,
	CompetitorSnapshotRepositoryLive,
	ListingImageRepositoryLive,
	OrderRepositoryLive,
	StockRepositoryLive,
	PackagingRepositoryLive,
	ExpenseRepositoryLive,
	PrinterSlotRepositoryLive,
	PrinterSampleRepositoryLive,
	PlateRepositoryLive,
	PlateClearanceRepositoryLive,
	PrintReportRepositoryLive,
	FailureRepositoryLive,
	PlateVersionRepositoryLive,
	QueueRepositoryLive,
	RunningPrintRepositoryLive,
	TrayProfileRepositoryLive,
	WorkshopItemRepositoryLive,
	ShoppingItemRepositoryLive,
	NozzleRepositoryLive,
	BedRepositoryLive,
	FittedRepositoryLive,
	TaskRepositoryLive,
	AlertRepositoryLive,
	AlertPhoneRepositoryLive,
	AlertSettingsRepositoryLive,
	UpkeepRepositoryLive,
	ReorderSettingsRepositoryLive,
	TransactorLive,
)
