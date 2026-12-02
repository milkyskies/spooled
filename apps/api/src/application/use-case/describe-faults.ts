import { Effect } from "effect"
import { type PrinterFault, withText } from "../../domain/models/printer-fault"
import { PrinterErrorTexts } from "../../domain/services/printer-error-texts"

export const describeFaults = (faults: ReadonlyArray<PrinterFault>) =>
	Effect.gen(function* () {
		const texts = yield* PrinterErrorTexts

		return yield* Effect.forEach(faults, (fault) =>
			texts.peek(fault.key).pipe(Effect.map((text) => withText(fault, text))),
		)
	})
