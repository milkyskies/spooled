import { Array as Arr, Option } from "effect"
import type { PrintOutcome } from "../models/print-job"

export type ReasonFault = { readonly code: string; readonly text: Option.Option<string> }

const line = ({ code, text }: ReasonFault) =>
	Option.match(text, {
		onNone: () => `Printer code ${code}`,
		onSome: (sentence) => `${sentence} (${code})`,
	})

// What the printer says went wrong with a print that did not finish. None for a finished print, and for a failed one with no fault listed, because an empty reason is honest and a guess is not. A cancel is the owner's own doing, whatever else was listed. The newest fault comes first.
export const failureReasonOf = (
	outcome: PrintOutcome,
	faults: ReadonlyArray<ReasonFault>,
): Option.Option<string> => {
	switch (outcome) {
		case "success":
			return Option.none()
		case "cancelled":
			return Option.some("Cancelled by the owner")
		case "failed":
			return Arr.match(Arr.reverse(faults), {
				onEmpty: () => Option.none(),
				onNonEmpty: (newestFirst) => Option.some(newestFirst.map(line).join(" · ")),
			})
		default: {
			const exhaustive: never = outcome

			return exhaustive
		}
	}
}
