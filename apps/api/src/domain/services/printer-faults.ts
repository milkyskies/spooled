import { Array as Arr, Option } from "effect"
import { PrinterFault } from "../models/printer-fault"
import type { PrinterStatus } from "../models/printer-report"
import { printerCode } from "./alert-message"
import { cancelCodes } from "./print-tracker"

// Severity 1 stops the print and 2 pauses it. 3 and 4 are notices, which can stand for a whole print and are left out.
const shownSeverity = 2

const hex = (value: number) => (value >>> 0).toString(16).toUpperCase().padStart(8, "0")

export const printErrorKey = (code: number) => hex(code)

const errorFault = (code: number) =>
	Option.some(
		new PrinterFault({ key: printErrorKey(code), code: printerCode(code), text: Option.none() }),
	)

const listedFault = ({ attr, code }: { readonly attr: number; readonly code: number }) => {
	const severity = (code >>> 16) & 0xffff

	if (severity < 1 || severity > shownSeverity) return Option.none()

	const [a, b] = [hex(attr), hex(code)]

	return Option.some(
		new PrinterFault({
			key: `${a}${b}`,
			code: `${a.slice(0, 4)}-${a.slice(4)}-${b.slice(0, 4)}-${b.slice(4)}`,
			text: Option.none(),
		}),
	)
}

// The faults the latest reports list, without their texts. A cancel is the owner's own doing and is no fault.
export const faultsOf = ({ printError, hms }: PrinterStatus): ReadonlyArray<PrinterFault> => {
	const error =
		printError === undefined || printError === 0 || cancelCodes.has(printError)
			? Option.none()
			: errorFault(printError)

	return Arr.dedupeWith(
		[...Arr.getSomes([error]), ...Arr.getSomes((hms ?? []).map(listedFault))],
		(a, b) => a.key === b.key,
	)
}
