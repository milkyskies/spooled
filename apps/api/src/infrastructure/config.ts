import { Config, Option, Redacted } from "effect"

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

// An empty value is how .env.example leaves a setting unset.
const filled = <A>(value: Option.Option<A>, text: (value: A) => string) =>
	Option.filter(value, (present) => text(present).trim() !== "")

// The keys that sign web push messages. Without both of them phone alerts are off.
export const VapidConfig = Config.all({
	publicKey: Config.option(Config.String("VAPID_PUBLIC_KEY")),
	privateKey: Config.option(Config.Redacted("VAPID_PRIVATE_KEY")),
	subject: Config.option(Config.String("VAPID_SUBJECT")),
}).pipe(
	Config.map(({ publicKey, privateKey, subject }) => ({
		publicKey: filled(publicKey, (key) => key),
		privateKey: filled(privateKey, Redacted.value),
		subject: filled(subject, (text) => text).pipe(
			Option.getOrElse(() => "mailto:owner@example.com"),
		),
	})),
)
export type VapidKeys = {
	readonly publicKey: string
	readonly privateKey: Redacted.Redacted
	readonly subject: string
}

// None turns printer control off. Both are needed, so a driver is never called without its token.
export const StudioDriverConfig = Config.all({
	url: Config.option(Config.String("STUDIO_DRIVER_URL")),
	token: Config.option(Config.Redacted("STUDIO_DRIVER_TOKEN")),
}).pipe(
	Config.map(({ url, token }) =>
		Option.all({
			url: filled(url, (text) => text),
			token: filled(token, Redacted.value),
		}),
	),
)
export type StudioDriverConnection = Option.Option.Value<Config.Success<typeof StudioDriverConfig>>

// The address at which the Studio driver's Mac reaches this server, such as http://ceres:3000. Without it spooled cannot give Studio a link to a file, and starting a print is off.
export const SpooledUrlConfig = Config.option(Config.String("SPOOLED_URL")).pipe(
	Config.map((url) => filled(url, (text) => text)),
)
