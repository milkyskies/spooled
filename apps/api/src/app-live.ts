import { Layer } from "effect"
import { FailureLogLive } from "./application/use-case/failure-log"
import { IdGeneratorLive } from "./domain/services/id-generator"
import { PresetSyncLive } from "./domain/services/preset-sync"
import { PrintStartsLive } from "./domain/services/print-starts"
import { PrinterCommandsLive } from "./domain/services/printer-commands"
import { PrinterMonitorLive } from "./domain/services/printer-monitor"
import { PresetBundlesLive, StudioJobsLive } from "./domain/services/studio-jobs"
import { TrayReadingsLive } from "./domain/services/tray-readings"
import { RepositoriesLive } from "./infrastructure/db/repositories-live"
import { SqlLive } from "./infrastructure/db/sql-live"
import { FileLinksLive } from "./infrastructure/files/signed-file-links"
import { LoggerLive } from "./infrastructure/logger"
import { CameraLive } from "./infrastructure/printer/camera-feed"
import { PrinterErrorTextsLive } from "./infrastructure/printer/error-texts"
import { PrinterControlLive } from "./infrastructure/printer/studio-driver"
import { AlertChannelLive } from "./infrastructure/push/web-push-channel"
import { ActionRunnerLive } from "./presentation/actions/server"
import { AlertSenderLive } from "./presentation/alerts/server"
import { HttpServerLive } from "./presentation/http/server"
import { PresetSyncRunnerLive } from "./presentation/preset-sync/server"
import { PrinterListenerLive } from "./presentation/printer/server"

export const AppLive = Layer.mergeAll(
	HttpServerLive,
	PrinterListenerLive,
	AlertSenderLive,
	ActionRunnerLive,
	PresetSyncRunnerLive,
).pipe(
	Layer.provide(PresetSyncLive),
	Layer.provide(FailureLogLive),
	Layer.provide(AlertChannelLive),
	Layer.provide(RepositoriesLive),
	Layer.provide(IdGeneratorLive),
	Layer.provide(PrinterMonitorLive),
	Layer.provide(PrinterCommandsLive),
	Layer.provide(StudioJobsLive),
	Layer.provide(TrayReadingsLive),
	Layer.provide(PresetBundlesLive),
	Layer.provide(PrintStartsLive),
	Layer.provide(PrinterControlLive),
	Layer.provide(FileLinksLive),
	Layer.provide(CameraLive),
	Layer.provide(PrinterErrorTextsLive),
	Layer.provide(SqlLive),
	Layer.provide(LoggerLive),
)
