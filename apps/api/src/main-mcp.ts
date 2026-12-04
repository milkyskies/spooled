import { BunRuntime } from "@effect/platform-bun"
import { Layer } from "effect"
import { FailureLogLive } from "./application/use-case/failure-log"
import { IdGeneratorLive } from "./domain/services/id-generator"
import { PrintStartsLive } from "./domain/services/print-starts"
import { PrinterCommandsLive } from "./domain/services/printer-commands"
import { PrinterMonitorLive } from "./domain/services/printer-monitor"
import { PresetBundlesLive, StudioJobsLive } from "./domain/services/studio-jobs"
import { TrayReadingsLive } from "./domain/services/tray-readings"
import { RepositoriesLive } from "./infrastructure/db/repositories-live"
import { SqlLive } from "./infrastructure/db/sql-live"
import { FileLinksLive } from "./infrastructure/files/signed-file-links"
import { PrinterErrorTextsLive } from "./infrastructure/printer/error-texts"
import { PrinterControlLive } from "./infrastructure/printer/studio-driver"
import { AlertChannelLive } from "./infrastructure/push/web-push-channel"
import { McpServerStdioLive } from "./presentation/mcp/server"

// Stdio is the MCP protocol wire, so this entry point installs no logger on stdout.
McpServerStdioLive.pipe(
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
	Layer.provide(PrinterErrorTextsLive),
	Layer.provide(SqlLive),
	Layer.launch,
	BunRuntime.runMain,
)
