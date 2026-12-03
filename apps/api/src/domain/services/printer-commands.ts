import { Context, Effect, Layer, Option, Ref } from "effect"
import type { PrinterCommand } from "../models/printer-command"

// Holds the latest command in memory. A restart forgets a pending command, and the printer's next report shows what happened to it.
export class PrinterCommands extends Context.Service<
	PrinterCommands,
	{
		readonly latest: Effect.Effect<Option.Option<PrinterCommand>>
		// False when another command is still pending, and then nothing changes.
		readonly begin: (command: PrinterCommand) => Effect.Effect<boolean>
		// Changes the command only while it is the latest one and still pending.
		readonly settle: (
			id: string,
			settled: (pending: PrinterCommand) => PrinterCommand,
		) => Effect.Effect<Option.Option<PrinterCommand>>
	}
>()("PrinterCommands") {}

const isPending = (command: Option.Option<PrinterCommand>) =>
	Option.exists(command, ({ state }) => state === "pending")

export const PrinterCommandsLive = Layer.effect(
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
