import { Effect, Option } from "effect"
import { studioSlotOfName } from "../../domain/models/studio-slot"
import { PrinterControl } from "../../domain/services/printer-control"
import { type LoadSpoolInput, loadSpool, recordSpoolChoice } from "./load-spool"
import { planSpoolWrite, startSpoolWrite } from "./studio-jobs"

// The owner's choice of spool for a slot, which spooled also sets on the printer through Studio unless the slot already reports the spool's preset. The answer comes once the write has begun, and the slot's write state shows how it ends.
export const assignSpool = (input: LoadSpoolInput) =>
	Effect.gen(function* () {
		const control = yield* PrinterControl
		const slot = studioSlotOfName(input.slot)
		const spoolId = input.spoolId

		if (!control.setUp || Option.isNone(slot) || Option.isNone(spoolId))
			return yield* loadSpool(input)

		const plan = yield* planSpoolWrite(slot.value, spoolId.value)

		if (plan.kind === "matches") return yield* loadSpool(input)

		// The tray's values belong to the spool that was there before, so spooled records the choice without learning them.
		const recorded = yield* recordSpoolChoice(input.slot, spoolId.value)

		yield* startSpoolWrite(slot.value, plan)

		return recorded
	}).pipe(Effect.withSpan("assignSpool", { attributes: { "printer.slot": input.slot } }))
