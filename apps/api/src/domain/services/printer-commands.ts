import { Context, Effect, Layer, Option, Ref } from "effect"
import type { PrinterCommand } from "../models/printer-command"
import type { DbError } from "../repositories/db-error"

// The latest printer command. The server keeps it in Postgres, and a command a restart caught pending is settled as failed when the server starts again.
export class PrinterCommands extends Context.Service<
	PrinterCommands,
	{
		readonly latest: Effect.Effect<Option.Option<PrinterCommand>, DbError>
		// False when another command is still pending, and then nothing changes.
		readonly begin: (command: PrinterCommand) => Effect.Effect<boolean, DbError>
		// Changes the command only while it is the latest one and still pending.
		readonly settle: (
			id: string,
			settled: (pending: PrinterCommand) => PrinterCommand,
		) => Effect.Effect<Option.Option<PrinterCommand>, DbError>
	}
>()("PrinterCommands") {}

const isPending = (command: Option.Option<PrinterCommand>) =>
	Option.exists(command, ({ state }) => state === "pending")

// For tests that run without Postgres.
export const PrinterCommandsInMemory = Layer.effect(
	PrinterCommands,
	Effect.gen(function* () {
		const held = yield* Ref.make(Option.none<PrinterCommand>())

		return PrinterCommands.of({
			latest: Ref.get(held),
			begin: (command) =>
				Ref.modify(held, (current) =>
					isPending(current) ? [false, current] : [true, Option.some(command)],
				),
			settle: (id, settled) =>
				Ref.modify(held, (current) => {
					const pending = Option.filter(
						current,
						(command) => command.id === id && command.state === "pending",
					)

					if (Option.isNone(pending)) return [Option.none(), current]

					const next = Option.some(settled(pending.value))

					return [next, next]
				}),
		})
	}),
)
