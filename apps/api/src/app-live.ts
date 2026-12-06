import { Layer } from "effect"
import { FailureLogLive, keepFailures } from "./application/use-case/failure-log"
import { fillModelHashes } from "./application/use-case/fill-model-hashes"
import { settleRestartedCommands } from "./application/use-case/settle-restarted-commands"
import { IdGeneratorLive } from "./domain/services/id-generator"
import { PresetSyncLive } from "./domain/services/preset-sync"
import { PrinterMonitorLive } from "./domain/services/printer-monitor"
import { PresetBundlesLive } from "./domain/services/studio-jobs"
import { TrayReadingsLive } from "./domain/services/tray-readings"
import {
	PrinterCommandsLive,
	PrintStartsLive,
	StudioJobsLive,
} from "./infrastructure/db/command-store"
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

// Only the API server settles what a restart left waiting: the MCP server on stdio starts while the API server may still wait for the printer. Providing it first means no request begins a command before it runs.
const RestartedCommandsSettledLive = Layer.effectDiscard(settleRestartedCommands)

// The fill ends before the server takes an upload, so no upload is compared with a version that still holds fab's old STEP hash.
const ModelHashesFilledLive = Layer.effectDiscard(
	fillModelHashes.pipe(
		keepFailures("printer-listener", "fill the model fingerprints of kept files"),
	),
)

export const AppLive = Layer.mergeAll(
	HttpServerLive,
	PrinterListenerLive,
	AlertSenderLive,
	ActionRunnerLive,
	PresetSyncRunnerLive,
).pipe(
	Layer.provide(RestartedCommandsSettledLive),
	Layer.provide(ModelHashesFilledLive),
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
