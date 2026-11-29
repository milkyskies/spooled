import { Context, Data, type Stream } from "effect"
import type { PrinterEvent } from "../models/printer-report"

export class PrinterConnectionLost extends Data.TaggedError("PrinterConnectionLost")<{
	readonly reason: string
}> {}

export class PrinterFeed extends Context.Service<
	PrinterFeed,
	{
		// One connection to the printer. It fails when the connection drops, and running it again connects again.
		readonly events: Stream.Stream<PrinterEvent, PrinterConnectionLost>
	}
>()("PrinterFeed") {}
