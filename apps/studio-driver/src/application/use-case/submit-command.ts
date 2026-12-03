import { Duration, Effect, Option } from "effect"
import {
	type Command,
	CommandBusy,
	CommandNotFound,
	type CommandStatus,
	StudioUnavailable,
} from "../../domain/models/command"
import { CommandStore, IdGenerator, StudioLock } from "../../domain/repositories/command-store"
import { DriverTiming } from "../../domain/services/driver-timing"
import { keepCameraStopped } from "./keep-camera-stopped"
import { type DevicePage, openDevicePage } from "./open-device-page"
import { CommandFailed, pressControl } from "./press-control"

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

const runInBackground = (id: string, command: Command, page: DevicePage) =>
	Effect.gen(function* () {
		const store = yield* CommandStore
		const lock = yield* StudioLock
		const timing = yield* DriverTiming
		const seconds = Duration.toSeconds(timing.commandTimeout)

		const outcome = yield* lock
			.withStudio(pressControl(command, page).pipe(Effect.tap(() => stopCameraAfter(page))))
			.pipe(
				Effect.catchTag("DriverError", (error) =>
					Effect.fail(new CommandFailed({ reason: `cua-driver failed: ${error.reason}` })),
				),
				Effect.catchDefect((defect) =>
					Effect.fail(new CommandFailed({ reason: `The driver crashed: ${String(defect)}` })),
				),
				Effect.timeoutOrElse({
					duration: timing.commandTimeout,
					orElse: () =>
						Effect.fail(
							new CommandFailed({
								reason: `Studio did not finish the command within ${seconds} seconds`,
							}),
						),
				}),
				Effect.match({
					onSuccess: (): CommandStatus => ({ state: "sent", reason: Option.none() }),
					onFailure: (error): CommandStatus => ({
						state: "failed",
						reason: Option.some(error.reason),
					}),
				}),
			)

		yield* store.save(id, outcome)
	}).pipe(Effect.ensuring(CommandStore.use((store) => store.release)))

// Checks Studio and opens its Device tab before answering, so a missing Studio is refused at once. The press itself runs after the answer.
export const submitCommand = (command: Command) =>
	Effect.gen(function* () {
		const store = yield* CommandStore
		const lock = yield* StudioLock

		if (!(yield* store.claim))
			return yield* new CommandBusy({ reason: "Another command is still running" })

		const page = yield* lock.withStudio(openDevicePage).pipe(
			Effect.catchTag("DriverError", (error) =>
				Effect.fail(new StudioUnavailable({ reason: `cua-driver failed: ${error.reason}` })),
			),
			Effect.tapError(() => store.release),
		)
		const id = yield* IdGenerator.use((ids) => ids.next)

		yield* store.save(id, { state: "running", reason: Option.none() })
		yield* Effect.forkDetach(runInBackground(id, command, page))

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
