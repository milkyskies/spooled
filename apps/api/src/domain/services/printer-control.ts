import { Context, Data, Effect, Layer } from "effect"
import type { StudioMappingRow } from "../models/print-start"
import type { PrinterOrder } from "../models/printer-command"

// What spooled asks the driver to do. A print starts in two steps: print-prepare opens the file and its Send dialog and stops there, so spooled can check the dialog's slots before print-send presses Send.
export type DriverCommand =
	| PrinterOrder
	| { readonly kind: "print-prepare"; readonly fileUrl: string; readonly plate: number }
	| { readonly kind: "print-send"; readonly prepareId: string }
	| { readonly kind: "print-cancel"; readonly prepareId: string }

// The driver could not take or check a command. The reason is written for the owner.
export class ControlRefused extends Data.TaggedError("ControlRefused")<{
	readonly reason: string
}> {}

// How far the driver got with a command. Sent means the click went through, not that the printer obeyed. Prepared is a finished print-prepare, with the slots its Send dialog shows.
export type DriverProgress = Data.TaggedEnum<{
	Running: object
	Sent: object
	Prepared: {
		readonly prepareId: string
		readonly mapping: ReadonlyArray<StudioMappingRow>
	}
	Failed: { readonly reason: string }
}>
export const DriverProgress = Data.taggedEnum<DriverProgress>()

// The way a command reaches the printer. The Studio driver clicks Bambu Studio's own buttons, because the printer obeys only commands that Bambu's software signs.
export class PrinterControl extends Context.Service<
	PrinterControl,
	{
		readonly setUp: boolean
		// The driver's id for the command.
		readonly send: (command: DriverCommand) => Effect.Effect<string, ControlRefused>
		readonly progress: (id: string) => Effect.Effect<DriverProgress, ControlRefused>
	}
>()("PrinterControl") {}

const notSetUp = Effect.fail(new ControlRefused({ reason: "Printer control is not set up" }))

export const PrinterControlOff = Layer.succeed(PrinterControl, {
	setUp: false,
	send: () => notSetUp,
	progress: () => notSetUp,
})
