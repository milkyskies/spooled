import { Layer } from "effect"
import { IdGeneratorLive } from "./domain/services/id-generator"
import { RepositoriesLive } from "./infrastructure/db/repositories-live"
import { SqlLive } from "./infrastructure/db/sql-live"
import { LoggerLive } from "./infrastructure/logger"
import { HttpServerLive } from "./presentation/http/server"
import { PrinterListenerLive } from "./presentation/printer/server"

export const AppLive = Layer.mergeAll(HttpServerLive, PrinterListenerLive).pipe(
	Layer.provide(RepositoriesLive),
	Layer.provide(IdGeneratorLive),
	Layer.provide(SqlLive),
	Layer.provide(LoggerLive),
)
