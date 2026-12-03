import { Duration, Effect, Option } from "effect"
import {
	type ButtonCommand,
	type Command,
	CommandBusy,
	CommandNotFound,
	type CommandStatus,
	StudioUnavailable,
} from "../../domain/models/command"
import {
	CommandStore,
	IdGenerator,
	type PreparedPrints,
	StudioLock,
} from "../../domain/repositories/command-store"
import type { CuaDriver, DriverError, TextReader } from "../../domain/services/cua-driver"
import { DriverTiming } from "../../domain/services/driver-timing"
import type { PrintFiles } from "../../domain/services/print-file"
import { keepCameraStopped } from "./keep-camera-stopped"
import { type DevicePage, openDevicePage } from "./open-device-page"
import { pressControl } from "./press-control"
import { cancelPrint, type PrintResult, preparePrint, sendPrint, studioWindows } from "./print-job"
import { CommandFailed } from "./studio-steps"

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

type Work = Effect.Effect<
	PrintResult,
	CommandFailed | DriverError,
	CuaDriver | TextReader | DriverTiming | PrintFiles | PreparedPrints | IdGenerator
>

const pressInBackground = (command: ButtonCommand, page: DevicePage): Work =>
	pressControl(command, page).pipe(
		Effect.tap(() => stopCameraAfter(page)),
		Effect.as({ mapping: Option.none(), prepareId: Option.none() }),
	)

const printWork = (command: Exclude<Command, ButtonCommand>): Work => {
	switch (command.kind) {
		case "print-prepare":
			return preparePrint(command)
		case "print-send":
			return sendPrint(command).pipe(Effect.tap(() => stopCameraOnDevicePage))
		case "print-cancel":
			return cancelPrint(command)
		default: {
			const _exhaustive: never = command

			return _exhaustive
		}
	}
}

// After a send Studio jumps to its Device tab, which starts the Camera panel. Failing to stop it does not fail the send.
const stopCameraOnDevicePage = openDevicePage.pipe(
	Effect.flatMap(stopCameraAfter),
	Effect.catch((error) =>
		Effect.logWarning(`Studio's Camera panel could not be checked after the send: ${error.reason}`),
	),
)

const runInBackground = (id: string, work: Work, limit: Duration.Duration) =>
	Effect.gen(function* () {
		const store = yield* CommandStore
		const lock = yield* StudioLock
		const seconds = Duration.toSeconds(limit)

		const outcome = yield* lock.withStudio(work).pipe(
			Effect.catchTag("DriverError", (error) =>
				Effect.fail(new CommandFailed({ reason: `cua-driver failed: ${error.reason}` })),
			),
			Effect.catchDefect((defect) =>
				Effect.fail(new CommandFailed({ reason: `The driver crashed: ${String(defect)}` })),
			),
			Effect.timeoutOrElse({
				duration: limit,
				orElse: () =>
					Effect.fail(
						new CommandFailed({
							reason: `Studio did not finish the command within ${seconds} seconds`,
						}),
					),
			}),
			Effect.match({
				onSuccess: (result): CommandStatus => ({
					state: "sent",
					reason: Option.none(),
					...result,
				}),
				onFailure: (error): CommandStatus => ({
					state: "failed",
					reason: Option.some(error.reason),
					mapping: Option.none(),
					prepareId: Option.none(),
				}),
			}),
		)

		yield* store.save(id, outcome)
	}).pipe(Effect.ensuring(CommandStore.use((store) => store.release)))

const isButton = (command: Command): command is ButtonCommand =>
	command.kind === "pause" || command.kind === "resume" || command.kind === "stop"

const unavailable = (error: DriverError | CommandFailed) =>
	Effect.fail(
		new StudioUnavailable({
			reason: error._tag === "DriverError" ? `cua-driver failed: ${error.reason}` : error.reason,
		}),
	)

// Checks Studio before answering, so a missing Studio is refused at once. A button command also opens the Device tab first. The work itself runs after the answer.
export const submitCommand = (command: Command) =>
	Effect.gen(function* () {
		const store = yield* CommandStore
		const lock = yield* StudioLock
		const timing = yield* DriverTiming

		if (!(yield* store.claim))
			return yield* new CommandBusy({ reason: "Another command is still running" })

		const work = yield* (
			isButton(command)
				? lock.withStudio(openDevicePage).pipe(
						Effect.catchTag("DriverError", unavailable),
						Effect.map((page) => ({
							effect: pressInBackground(command, page),
							limit: timing.commandTimeout,
						})),
					)
				: lock
						.withStudio(studioWindows)
						.pipe(
							Effect.catchTags({ DriverError: unavailable, CommandFailed: unavailable }),
							Effect.as({ effect: printWork(command), limit: timing.printTimeout }),
						)
		).pipe(Effect.tapError(() => store.release))
		const id = yield* IdGenerator.use((ids) => ids.next)

		yield* store.save(id, {
			state: "running",
			reason: Option.none(),
			mapping: Option.none(),
			prepareId: Option.none(),
		})
		yield* Effect.forkDetach(runInBackground(id, work.effect, work.limit))

		return { id }
	})

export const getCommand = (id: string) =>
	CommandStore.use((store) => store.get(id)).pipe(
		Effect.flatMap(
			Option.match({
				onNone: () => Effect.fail(new CommandNotFound({ reason: `No command ${id}` })),
				onSome: Effect.succeed,
			}),
		),
	)
