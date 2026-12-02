import { Option } from "effect"
import type { NewAction } from "../models/action"
import type { PrintEvent } from "../models/print-event"

// The one place that says which work follows which event. A new kind of event does not build until it is named here.
export const actionsFor = (
	event: PrintEvent,
): ReadonlyArray<Pick<NewAction, "kind" | "subject">> => {
	switch (event.kind) {
		case "print_started":
			return Option.match(event.plateName, {
				onNone: () => [],
				onSome: (subject) => [{ kind: "move_queue_entry", subject }],
			})
		case "print_ended":
			return []
		default: {
			const _exhaustive: never = event.kind

			return _exhaustive
		}
	}
}
