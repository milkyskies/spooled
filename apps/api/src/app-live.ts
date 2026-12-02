import { Layer } from "effect"
import { IdGeneratorLive } from "./domain/services/id-generator"
import { PrinterMonitorLive } from "./domain/services/printer-monitor"
import { RepositoriesLive } from "./infrastructure/db/repositories-live"
import { SqlLive } from "./infrastructure/db/sql-live"
import { LoggerLive } from "./infrastructure/logger"
import { PrinterErrorTextsLive } from "./infrastructure/printer/error-texts"
import { AlertChannelLive } from "./infrastructure/push/web-push-channel"
import { AlertSenderLive } from "./presentation/alerts/server"
import { HttpServerLive } from "./presentation/http/server"
import { PrinterListenerLive } from "./presentation/printer/server"

export const AppLive = Layer.mergeAll(HttpServerLive, PrinterListenerLive, AlertSenderLive).pipe(
	Layer.provide(AlertChannelLive),
	Layer.provide(RepositoriesLive),
	Layer.provide(IdGeneratorLive),
	Layer.provide(PrinterMonitorLive),
	Layer.provide(PrinterErrorTextsLive),
	Layer.provide(SqlLive),
	Layer.provide(LoggerLive),
)
