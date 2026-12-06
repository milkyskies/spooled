import { homedir, tmpdir } from "node:os"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { Config, Option, Redacted } from "effect"

const bundledOcr = fileURLToPath(new URL("../../bin/ocr", import.meta.url))
const bundledHelper = fileURLToPath(
	new URL("../../linux/helper/studio_desktop.py", import.meta.url),
)

// macOS drives the desktop Studio through cua-driver and Vision. Linux drives the flatpak Studio on its own virtual display through linux/helper.
export type Backend = "macos" | "linux"

export const backend: Backend = process.platform === "linux" ? "linux" : "macos"

const onLinux = backend === "linux"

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

// On Linux the driver listens on the docker_gwbridge address alone, so neither the LAN nor the tailnet reaches it. A missing setting falls back to loopback, never to every interface.
export const ServerConfig = Config.all({
	token: Config.Redacted("STUDIO_DRIVER_TOKEN"),
	port: Config.Port("STUDIO_DRIVER_PORT").pipe(Config.withDefault(4630)),
	host: Config.option(Config.String("STUDIO_DRIVER_HOST")).pipe(
		Config.map((host) =>
			host.pipe(
				Option.filter((value) => value.trim() !== ""),
				Option.orElse(() => (onLinux ? Option.some("127.0.0.1") : Option.none())),
			),
		),
	),
})

export const ToolsConfig = Config.all({
	cuaDriverPath: pathOr("CUA_DRIVER_PATH", "cua-driver"),
	ocrPath: pathOr("STUDIO_DRIVER_OCR_PATH", bundledOcr),
	studioAppPath: pathOr("STUDIO_APP_PATH", "/Applications/BambuStudio.app"),
})

export const flatpakConfigFolder = (flatpakId: string) =>
	join(homedir(), ".var", "app", flatpakId, "config", "BambuStudio")

// The helper runs with the uv venv beside it, which sees the system's python3-gi for AT-SPI.
export const LinuxConfig = Config.all({
	helperPath: pathOr("STUDIO_DESKTOP_HELPER", bundledHelper),
	display: pathOr("STUDIO_DISPLAY", ":77"),
	flatpakId: pathOr("STUDIO_FLATPAK_ID", "com.bambulab.BambuStudio"),
	// Studio's name on the AT-SPI bus. Its process is bambustu_main.
	atspiApp: Config.succeed("bambu-studio"),
	// The main window's client size that fills the session's 1920x1080 display under openbox's frame.
	fitWidth: Config.Int("STUDIO_FIT_WIDTH").pipe(Config.withDefault(1918)),
	fitHeight: Config.Int("STUDIO_FIT_HEIGHT").pipe(Config.withDefault(1050)),
})

// The driver's own state: which project it opened in Studio, and on Linux the evidence beside it.
export const StateConfig = Config.all({
	statePath: pathOr(
		"STUDIO_DRIVER_STATE_PATH",
		onLinux
			? join(homedir(), ".local", "state", "spooled-studio-driver")
			: join(homedir(), "Library", "Application Support", "spooled-studio-driver"),
	),
})

// Beside the launchd agent's log, ~/Library/Logs/spooled-studio-driver.log, or in the user's state folder on Linux.
export const EvidenceConfig = Config.all({
	evidencePath: pathOr(
		"STUDIO_DRIVER_EVIDENCE_PATH",
		onLinux
			? join(homedir(), ".local", "state", "spooled-studio-driver", "evidence")
			: join(homedir(), "Library", "Logs", "spooled-studio-driver-evidence"),
	),
})

// The flatpak Studio sees the home folder but not the host's /tmp, so on Linux the sliced files wait under ~/.cache.
export const PrintsConfig = Config.all({
	printsPath: pathOr(
		"STUDIO_DRIVER_PRINTS_PATH",
		onLinux
			? join(homedir(), ".cache", "spooled-studio-driver", "prints")
			: join(tmpdir(), "spooled-studio-driver"),
	),
})

const studioSupport = onLinux
	? flatpakConfigFolder("com.bambulab.BambuStudio")
	: join(homedir(), "Library", "Application Support", "BambuStudio")

// Studio's own folders: under Application Support on macOS, and in the flatpak's config folder on Linux.
export const PresetsConfig = Config.all({
	userPresetsPath: pathOr("STUDIO_USER_PRESETS_PATH", join(studioSupport, "user")),
	systemPresetsPath: pathOr("STUDIO_SYSTEM_PRESETS_PATH", join(studioSupport, "system", "BBL")),
	// The flatpak Studio reads the home folder, so on Linux the bundle waits under ~/.cache, as sliced files do, and the chooser takes its absolute path.
	downloadPath: pathOr(
		"STUDIO_DRIVER_DOWNLOAD_PATH",
		onLinux
			? join(homedir(), ".cache", "spooled-studio-driver", "presets")
			: join(homedir(), "Downloads", "spooled"),
	),
	studioConfigPath: pathOr("STUDIO_CONFIG_PATH", join(studioSupport, "BambuStudio.conf")),
})

// moss-gateway's error inbox, where every failed command is reported once. Both optional: with either unset nothing is sent. The token is the project secret moss made with `herd errors sender spooled`.
export const ErrorInboxConfig = Config.all({
	url: Config.option(Config.String("ERROR_INBOX_URL")).pipe(
		Config.map((value) => value.pipe(Option.filter((url) => url.trim() !== ""))),
	),
	token: Config.option(Config.Redacted("ERROR_INBOX_TOKEN")).pipe(
		Config.map((value) =>
			value.pipe(Option.filter((token) => Redacted.value(token).trim() !== "")),
		),
	),
})
