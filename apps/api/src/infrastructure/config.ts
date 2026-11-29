import { Config, Option } from "effect"

export const AppConfig = Config.all({
	databaseUrl: Config.Redacted("DATABASE_URL"),
	port: Config.Port("PORT").pipe(Config.withDefault(3000)),
	logLevel: Config.LogLevel("LOG_LEVEL").pipe(Config.withDefault("Info" as const)),
	logFormat: Config.Literals(["pretty", "json"], "LOG_FORMAT").pipe(
		Config.withDefault("pretty" as const),
	),
})

// None turns the printer listener off, so a partly filled set never starts a half-configured connection.
export const PrinterConfig = Config.all({
	host: Config.option(Config.String("PRINTER_HOST")),
	serial: Config.option(Config.String("PRINTER_SERIAL")),
	accessCode: Config.option(Config.Redacted("PRINTER_ACCESS_CODE")),
}).pipe(Config.map(Option.all))
export type PrinterConnection = Option.Option.Value<Config.Success<typeof PrinterConfig>>
