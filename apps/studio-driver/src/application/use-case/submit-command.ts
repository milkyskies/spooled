import { Cause, Duration, Effect, Option } from "effect"
import {
	type Command,
	CommandBusy,
	CommandNotFound,
	type CommandStatus,
	type DeviceCommand,
	StudioUnavailable,
} from "../../domain/models/command"
import {
	busy,
	type CommandError,
	driverCrashed,
	type Failure,
	notConfirmed,
	toFailure,
} from "../../domain/models/failure"
import {
	CommandStore,
	IdGenerator,
	type PreparedPrints,
	StudioLock,
} from "../../domain/repositories/command-store"
import type { AppControls } from "../../domain/services/app-controls"
import type { CuaDriver, DriverError, TextReader } from "../../domain/services/cua-driver"
import { DismissedDialogs } from "../../domain/services/dismissed-dialogs"
import { DriverTiming } from "../../domain/services/driver-timing"
import { ErrorInbox } from "../../domain/services/error-inbox"
import { Evidence } from "../../domain/services/evidence"
import type { OpenedProjects } from "../../domain/services/opened-project"
import type { PresetFiles } from "../../domain/services/preset-files"
import type { PrintFiles } from "../../domain/services/print-file"
import type { ScreenSession } from "../../domain/services/screen-session"
import type { StudioBackend } from "../../domain/services/studio-backend"
import { setSpeed, setTemperature } from "./device-settings"
import { failureReport } from "./error-report"
import { keepCameraStopped } from "./keep-camera-stopped"
import { type DevicePage, openDevicePage } from "./open-device-page"
import { deletePresets, importPresets } from "./presets"
import { pressControl } from "./press-control"
import { cancelPrint, type PrintResult, preparePrint, sendPrint, studioWindows } from "./print-job"
import { skipObjects } from "./skip-objects"
import { feedSlot } from "./slot-feed"
import { setSlot } from "./slot-set"

// A command leaves the Device tab open, so it also stops the Camera panel. A camera that cannot be stopped does not fail the command; the self-check reports it.
const stopCameraAfter = (page: DevicePage) =>
	keepCameraStopped(page).pipe(
		Effect.tap(({ camera }) =>
			camera === "playing"
				? Effect.logWarning("Studio's Camera panel is still playing")
				: Effect.void,
		),
		Effect.catchTag("DriverError", (error) =>
			Effect.logWarning(`Studio's Camera panel could not be checked: ${error.reason}`),
		),
	)

const noResult: PrintResult = { mapping: Option.none(), prepareId: Option.none() }

type Work = Effect.Effect<
	PrintResult,
	CommandError | DriverError,
	| CuaDriver
	| AppControls
	| TextReader
	| ScreenSession
	| StudioBackend
	| DriverTiming
	| PrintFiles
	| OpenedProjects
	| PresetFiles
	| PreparedPrints
	| IdGenerator
	| Evidence
>

const onDevicePage = (command: DeviceCommand, page: DevicePage) => {
	switch (command.kind) {
		case "pause":
		case "resume":
		case "stop":
			return pressControl({ kind: command.kind }, page)
		case "slot-load":
		case "slot-unload":
			return feedSlot(command, page)
		case "skip-objects":
			return skipObjects(command, page)
		case "speed":
			return setSpeed(command, page)
		case "temperature":
			return setTemperature(command, page)
		default: {
			const _exhaustive: never = command

			return _exhaustive
		}
	}
}

const pressInBackground = (command: DeviceCommand, page: DevicePage): Work =>
	onDevicePage(command, page).pipe(
		Effect.tap(() => stopCameraAfter(page)),
		Effect.as(noResult),
	)

// After a send Studio jumps to its Device tab, which starts the Camera panel. Failing to stop it does not fail the send.
const stopCameraOnDevicePage = openDevicePage.pipe(
	Effect.flatMap(stopCameraAfter),
	Effect.catch((error) =>
		Effect.logWarning(
			`Studio's Camera panel could not be checked after the send: ${error.message}`,
		),
	),
)

const studioWork = (command: Exclude<Command, DeviceCommand>): Work => {
	switch (command.kind) {
		case "print-prepare":
			return preparePrint(command)
		case "print-send":
			return sendPrint(command).pipe(Effect.tap(() => stopCameraOnDevicePage))
		case "print-cancel":
			return cancelPrint(command)
		case "presets-import":
			return importPresets(command).pipe(Effect.as(noResult))
		case "presets-delete":
			return deletePresets(command).pipe(Effect.as(noResult))
		case "slot-set":
			return setSlot(command).pipe(Effect.as(noResult))
		default: {
			const _exhaustive: never = command

			return _exhaustive
		}
	}
}

const deviceKinds: ReadonlyArray<Command["kind"]> = [
	"pause",
	"resume",
	"stop",
	"skip-objects",
	"slot-load",
	"slot-unload",
	"speed",
	"temperature",
]

// These run on the Device tab, which the driver opens before it answers.
const isDeviceCommand = (command: Command): command is DeviceCommand =>
	deviceKinds.includes(command.kind)

// A send that Studio never confirmed may still have reached the printer, so repeating it could start the print twice. spooled reads the printer's state again before anyone sends it again. A repeated skip cannot double: Studio greys out an object the printer already skipped.
const retryFor = (command: Command, failure: Failure): Failure =>
	command.kind === "print-send" && failure.kind === "NotConfirmed"
		? {
				...failure,
				retry: "never",
				fix: "The job may have reached the printer. Read the printer's state in spooled before preparing the print again",
			}
		: failure

const crashed = (error: DriverError) =>
	driverCrashed("cua-driver could not drive Studio", { cuaDriver: error.reason })

const failedStatus = (failure: Failure): CommandStatus => ({
	state: "failed",
	error: Option.some(failure),
	mapping: Option.none(),
	prepareId: Option.none(),
})

// The evidence is saved inside the lock, so it shows Studio as the failed command left it.
const settle = (command: Command, work: Work, limit: Duration.Duration) =>
	Effect.gen(function* () {
		const lock = yield* StudioLock
		const evidence = yield* Evidence
		const seconds = Duration.toSeconds(limit)
		// The harmless dialogs this command closes, which a failure then reports.
		const dismissed: Array<string> = []

		return yield* lock.withStudio(
			work.pipe(
				Effect.provideService(DismissedDialogs, { closed: dismissed }),
				Effect.catchTag("DriverError", (error) => Effect.fail(crashed(error))),
				Effect.catchDefect((defect) =>
					Effect.fail(
						driverCrashed("The Studio driver crashed", {
							defect: Cause.pretty(Cause.die(defect)),
						}),
					),
				),
				Effect.timeoutOrElse({
					duration: limit,
					orElse: () =>
						Effect.fail(
							notConfirmed(`Studio did not finish the command within ${seconds} seconds`),
						),
				}),
				Effect.matchEffect({
					onSuccess: (result) =>
						Effect.succeed<CommandStatus>({ state: "sent", error: Option.none(), ...result }),
					onFailure: (error) =>
						evidence.capture(command.kind).pipe(
							Effect.map((saved) => {
								const failure = retryFor(command, toFailure(error))

								return failedStatus({
									...failure,
									detail: {
										...failure.detail,
										...(dismissed.length > 0 ? { dismissed: dismissed.join("; ") } : {}),
										...saved,
									},
								})
							}),
						),
				}),
			),
		)
	})

const runInBackground = (id: string, command: Command, work: Work, limit: Duration.Duration) =>
	Effect.gen(function* () {
		const store = yield* CommandStore
		const status = yield* settle(command, work, limit)

		if (status.state === "failed")
			yield* Effect.logWarning(`${command.kind} failed`, Option.getOrUndefined(status.error))

		yield* store.save(id, status)

		// Reported after the status is saved, and in its own fiber, so the command never waits on the inbox and a send that fails never touches it.
		if (status.state === "failed" && Option.isSome(status.error)) {
			const inbox = yield* ErrorInbox

			yield* Effect.forkDetach(
				inbox
					.report(failureReport(id, command.kind, status.error.value))
					.pipe(Effect.ignoreCause({ log: "Warn", message: "could not report the failure" })),
			)
		}
	}).pipe(Effect.ensuring(CommandStore.use((store) => store.release)))

const unavailable = (error: CommandError | DriverError) =>
	Effect.gen(function* () {
		const evidence = yield* Evidence
		const failure = error._tag === "DriverError" ? toFailure(crashed(error)) : toFailure(error)
		const saved = yield* evidence.capture("refused")

		return yield* new StudioUnavailable({
			error: { ...failure, detail: { ...failure.detail, ...saved } },
		})
	})

// Checks Studio before answering, so a missing Studio is refused at once. A command on the Device tab also opens the Device tab first. The work itself runs after the answer. Until the work is forked, any end of the request, a caller that gives up included, frees the command slot.
export const submitCommand = (command: Command) =>
	Effect.gen(function* () {
		const store = yield* CommandStore
		const lock = yield* StudioLock
		const timing = yield* DriverTiming

		if (!(yield* store.claim)) return yield* new CommandBusy({ error: toFailure(busy()) })

		return yield* Effect.gen(function* () {
			const work = yield* Effect.gen(function* () {
				if (isDeviceCommand(command)) {
					const page = yield* lock.withStudio(openDevicePage)

					return {
						effect: pressInBackground(command, page),
						// The Skip Objects dialog downloads the plate's files from the printer before it lists them.
						limit: command.kind === "skip-objects" ? timing.printTimeout : timing.commandTimeout,
					}
				}

				yield* lock.withStudio(studioWindows)

				return {
					effect: studioWork(command),
					limit:
						command.kind.startsWith("print-") || command.kind.startsWith("presets-")
							? timing.printTimeout
							: timing.commandTimeout,
				}
			}).pipe(Effect.catch((error) => unavailable(error)))
			const id = yield* IdGenerator.use((ids) => ids.next)

			yield* store.save(id, {
				state: "running",
				error: Option.none(),
				mapping: Option.none(),
				prepareId: Option.none(),
			})
			yield* Effect.forkDetach(runInBackground(id, command, work.effect, work.limit))

			return { id }
		}).pipe(Effect.onError(() => store.release))
	})

export const getCommand = (id: string) =>
	CommandStore.use((store) => store.get(id)).pipe(
		Effect.flatMap(
			Option.match({
				onNone: () => Effect.fail(new CommandNotFound({ id })),
				onSome: Effect.succeed,
			}),
		),
	)
