import { Context, Data, Effect, Layer } from "effect"
import type { PrinterOrder } from "../models/printer-command"

// The driver could not take or check a command. The reason is written for the owner.
export class ControlRefused extends Data.TaggedError("ControlRefused")<{
	readonly reason: string
}> {}

// How far the driver got with a command. Sent means the click went through, not that the printer obeyed.
export type DriverProgress = Data.TaggedEnum<{
	Running: object
	Sent: object
	Failed: { readonly reason: string }
}>
export const DriverProgress = Data.taggedEnum<DriverProgress>()

// The way a command reaches the printer. The Studio driver clicks Bambu Studio's own buttons, because the printer obeys only commands that Bambu's software signs.
export class PrinterControl extends Context.Service<
	PrinterControl,
	{
		readonly setUp: boolean
		// The driver's id for the command.
		readonly send: (order: PrinterOrder) => Effect.Effect<string, ControlRefused>
		readonly progress: (id: string) => Effect.Effect<DriverProgress, ControlRefused>
	}
>()("PrinterControl") {}

const notSetUp = Effect.fail(new ControlRefused({ reason: "Printer control is not set up" }))

export const PrinterControlOff = Layer.succeed(PrinterControl, {
	setUp: false,
	send: () => notSetUp,
	progress: () => notSetUp,
})
