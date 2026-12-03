import { fileURLToPath } from "node:url"
import { Config, Option } from "effect"

const bundledOcr = fileURLToPath(new URL("../../bin/ocr", import.meta.url))

// An empty value is how .env.example leaves a setting unset.
const pathOr = (name: string, fallback: string) =>
	Config.option(Config.String(name)).pipe(
		Config.map((value) =>
			value.pipe(
				Option.filter((path) => path.trim() !== ""),
				Option.getOrElse(() => fallback),
			),
		),
	)

export const ServerConfig = Config.all({
	token: Config.Redacted("STUDIO_DRIVER_TOKEN"),
	port: Config.Port("STUDIO_DRIVER_PORT").pipe(Config.withDefault(4630)),
})

export const ToolsConfig = Config.all({
	cuaDriverPath: pathOr("CUA_DRIVER_PATH", "cua-driver"),
	ocrPath: pathOr("STUDIO_DRIVER_OCR_PATH", bundledOcr),
	studioAppPath: pathOr("STUDIO_APP_PATH", "/Applications/BambuStudio.app"),
})
