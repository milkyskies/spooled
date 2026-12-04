import { Duration, Effect, FileSystem, Layer, Option, Schedule, Schema, Semaphore } from "effect"
import { ChildProcessSpawner } from "effect/process"
import { permissionMissing } from "../domain/models/failure"
import { StudioWindow } from "../domain/models/studio-window"
import { CuaDriver, DriverError } from "../domain/services/cua-driver"
import { ToolsConfig } from "./config"
import { pngSize } from "./png-size"
import { runProcess } from "./run-process"

const Envelope = Schema.Struct({
	content: Schema.Array(
		Schema.Struct({ type: Schema.String, text: Schema.optionalKey(Schema.String) }),
	),
	structuredContent: Schema.optionalKey(Schema.Unknown),
	isError: Schema.optionalKey(Schema.Boolean),
})

const Apps = Schema.Struct({
	apps: Schema.Array(
		Schema.Struct({ bundle_id: Schema.String, pid: Schema.Number, running: Schema.Boolean }),
	),
})

const Windows = Schema.Struct({ windows: Schema.Array(StudioWindow) })

const WindowState = Schema.Struct({ tree_markdown: Schema.String })

const decode =
	<S extends Schema.Top>(schema: S, tool: string) =>
	(input: unknown) =>
		Schema.decodeUnknownEffect(schema)(input).pipe(
			Effect.mapError(
				(error) =>
					new DriverError({ reason: `${tool} answered in an unexpected shape: ${error.message}` }),
			),
		)

const text = (envelope: typeof Envelope.Type) =>
	envelope.content.map((block) => block.text ?? "").join("\n")

const grants = ["Accessibility", "Screen Recording"] as const

// check_permissions answers one line per grant, such as "✅ Accessibility: granted.".
export const missingGrants = (answer: string) =>
	grants.filter((grant) => {
		const line = answer.split("\n").find((candidate) => candidate.includes(`${grant}:`))

		return line === undefined || !/\bgranted\b/u.test(line) || /\bnot granted\b/iu.test(line)
	})

const settingsPane = (grant: (typeof grants)[number]) =>
	grant === "Accessibility" ? "Accessibility" : "Screen & System Audio Recording"

const cuaDriverDenied = (missing: ReadonlyArray<(typeof grants)[number]>) =>
	permissionMissing(
		`macOS has not given CuaDriver ${missing.join(" and ")}, so the driver cannot see or press anything in Studio`,
		`In System Settings > Privacy & Security, turn on CuaDriver under ${missing.map(settingsPane).join(" and under ")}, then run \`cua-driver stop\` so the daemon restarts with the grant`,
		{ checkPermissions: missing.join(", ") },
	)

const daemonStart = { schedule: Schedule.spaced("250 millis"), times: 40 }

// A tool call answers in under a second, and a screenshot or a tree of the Device tab in a few.
const callLimit = Duration.seconds(20)
const statusLimit = Duration.seconds(5)

export const CuaDriverLive = Layer.effect(
	CuaDriver,
	Effect.gen(function* () {
		const { cuaDriverPath } = yield* ToolsConfig
		const fs = yield* FileSystem.FileSystem
		const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

		const run = (program: string, args: ReadonlyArray<string>, limit: Duration.Duration) =>
			runProcess(program, args, limit).pipe(
				Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, spawner),
			)

		const daemonRunning = run(cuaDriverPath, ["status"], statusLimit).pipe(
			Effect.map((output) => output.exitCode === 0),
		)

		const daemonLock = yield* Semaphore.make(1)

		// Without a daemon, `cua-driver call` runs in this process, and macOS checks the program that started the driver for Accessibility and Screen Recording: bun under the launchd agent, which has neither, so every window comes back untitled. The daemon runs as CuaDriver.app through LaunchServices, which `open` gives it, so CuaDriver's own grants apply.
		const ensureDaemon = daemonLock.withPermit(
			Effect.gen(function* () {
				if (yield* daemonRunning) return

				yield* Effect.logInfo("Starting the cua-driver daemon as CuaDriver.app")

				const opened = yield* run(
					"/usr/bin/open",
					["-n", "-g", "-a", "CuaDriver", "--args", "serve"],
					statusLimit,
				)

				if (opened.exitCode !== 0)
					return yield* new DriverError({
						reason: `CuaDriver.app could not be opened: ${opened.stderr.trim()}`,
					})

				yield* daemonRunning.pipe(
					Effect.filterOrFail(
						(running) => running,
						() =>
							new DriverError({ reason: "the cua-driver daemon did not start within 10 seconds" }),
					),
					Effect.retry(daemonStart),
				)
			}),
		)

		const call = (tool: string, args: object, extra: ReadonlyArray<string> = []) =>
			Effect.gen(function* () {
				yield* ensureDaemon

				const output = yield* run(
					cuaDriverPath,
					["call", tool, JSON.stringify(args), "--raw", "--compact", ...extra],
					callLimit,
				)

				if (output.stdout.trim() === "")
					return yield* new DriverError({
						reason: `${tool} failed: ${output.stderr.trim() || `exit code ${output.exitCode}`}`,
					})

				const envelope = yield* decode(Schema.fromJsonString(Envelope), tool)(output.stdout)

				if (envelope.isError === true)
					return yield* new DriverError({ reason: `${tool} failed: ${text(envelope)}` })

				return envelope
			})

		const structured = <S extends Schema.Top>(tool: string, args: object, schema: S) =>
			call(tool, args).pipe(
				Effect.flatMap((envelope) => decode(schema, tool)(envelope.structuredContent)),
			)

		return CuaDriver.of({
			checkAccess: call("check_permissions", { prompt: false }).pipe(
				Effect.flatMap((envelope) => {
					const missing = missingGrants(text(envelope))

					return missing.length === 0 ? Effect.void : Effect.fail(cuaDriverDenied(missing))
				}),
			),
			findRunningApp: (bundleId) =>
				structured("list_apps", {}, Apps).pipe(
					Effect.map(({ apps }) =>
						Option.fromNullishOr(
							apps.find((app) => app.bundle_id === bundleId && app.running && app.pid > 0),
						).pipe(Option.map((app) => app.pid)),
					),
				),
			listWindows: (pid) =>
				structured("list_windows", { pid }, Windows).pipe(Effect.map(({ windows }) => windows)),
			windowTree: (pid, windowId) =>
				structured("get_window_state", { pid, window_id: windowId }, WindowState).pipe(
					Effect.map((state) => state.tree_markdown),
				),
			screenshot: (windowId) =>
				Effect.scoped(
					Effect.gen(function* () {
						const file = yield* fs.makeTempFileScoped({ suffix: ".png" })

						yield* call("screenshot", { window_id: windowId, format: "png" }, [
							"--screenshot-out-file",
							file,
						])

						const png = yield* fs.readFile(file)

						return { png, ...pngSize(png) }
					}),
				).pipe(
					Effect.catchTag("PlatformError", (error) =>
						Effect.fail(
							new DriverError({ reason: `screenshot could not be read: ${error.message}` }),
						),
					),
				),
			pressElement: (pid, windowId, elementIndex) =>
				call("click", { pid, window_id: windowId, element_index: elementIndex }).pipe(
					Effect.asVoid,
				),
			clickAt: (pid, windowId, x, y) =>
				call("click", { pid, window_id: windowId, x, y }).pipe(Effect.asVoid),
			// The window id is ignored: on the Mac a modal dialog is already the key window.
			pressKey: (pid, key) => call("press_key", { pid, key }).pipe(Effect.asVoid),
			hotkey: (pid, keys) => call("hotkey", { pid, keys }).pipe(Effect.asVoid),
			typeText: (pid, text) => call("type_text", { pid, text }).pipe(Effect.asVoid),
		})
	}),
)
