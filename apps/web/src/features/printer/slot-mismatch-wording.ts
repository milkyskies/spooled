import type { SlotMismatch } from "@/models/slot-mismatch"

export const mismatchText = (mismatch: SlotMismatch): string => {
	switch (mismatch.reason) {
		case "material":
			return `Printer reads ${mismatch.reported}, spool is ${mismatch.recorded}`
		case "colour":
			return `Printer shows ${mismatch.reported}, spool is ${mismatch.recorded}`
		default: {
			const _exhaustive: never = mismatch.reason

			return _exhaustive
		}
	}
}
