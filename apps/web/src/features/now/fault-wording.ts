import type { PrinterFault } from "@/models/printer-status"

const unknownText = "The printer reported a fault that spooled has no text for"

const sentenceOf = (fault: PrinterFault) => fault.text ?? unknownText

export interface FaultWording {
	readonly title: string
	readonly lines: ReadonlyArray<string>
}

// Undefined when the printer lists no fault. Several faults are listed one by one under a count.
export const faultWording = (faults: ReadonlyArray<PrinterFault>): FaultWording | undefined => {
	const [only, ...others] = faults

	if (only === undefined) return undefined

	if (others.length === 0) return { title: sentenceOf(only), lines: [`Code ${only.code}`] }

	return {
		title: `${faults.length} faults`,
		lines: faults.map((fault) => `${sentenceOf(fault)} (${fault.code})`),
	}
}
