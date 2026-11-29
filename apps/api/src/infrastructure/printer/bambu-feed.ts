import { Cause, Effect, Layer, Option, Queue, Redacted, Stream } from "effect"
import { connect } from "mqtt"
import { PrinterEvent } from "../../domain/models/printer-report"
import { PrinterConnectionLost, PrinterFeed } from "../../domain/services/printer-feed"
import type { PrinterConnection } from "../config"
import { decodeReport } from "./report"

// Asks for every field at once, because the printer otherwise sends only what changes.
const pushAll = JSON.stringify({
	pushing: { sequence_id: "0", command: "pushall", version: 1, push_target: 1 },
})

const listen = (
	{ host, serial, accessCode }: PrinterConnection,
	queue: Queue.Queue<PrinterEvent, PrinterConnectionLost | Cause.Done>,
) =>
	Effect.gen(function* () {
		const client = yield* Effect.acquireRelease(
			Effect.sync(() =>
				connect({
					protocol: "mqtts",
					host,
					port: 8883,
					username: "bblp",
					password: Redacted.value(accessCode),
					protocolVersion: 4,
					// The printer's certificate is signed by Bambu's own authority and names its serial number, not its address.
					rejectUnauthorized: false,
					servername: serial,
					connectTimeout: 10_000,
					// The stream reconnects with backoff, so the client must not retry on its own.
					reconnectPeriod: 0,
				}),
			),
			(open) => Effect.sync(() => open.end(true)),
		)
		const lose = (reason: string) =>
			Queue.failCauseUnsafe(queue, Cause.fail(new PrinterConnectionLost({ reason })))

		client.on("error", (error) => lose(error.message))
		client.on("close", () => lose("the connection closed"))
		client.on("message", (_topic, payload) => {
			const event = decodeReport(payload.toString("utf8"))

			if (Option.isSome(event)) Queue.offerUnsafe(queue, event.value)
		})
		client.on("connect", () => {
			client.subscribe(`device/${serial}/report`, (error) => {
				if (error) {
					lose(error.message)
					return
				}

				Queue.offerUnsafe(queue, PrinterEvent.Connected())
				client.publish(`device/${serial}/request`, pushAll)
			})
		})
	})

export const bambuFeedLive = (connection: PrinterConnection) =>
	Layer.succeed(PrinterFeed, {
		events: Stream.callback<PrinterEvent, PrinterConnectionLost>((queue) =>
			listen(connection, queue),
		),
	})
