import { format } from "date-fns"

// Japanese Excel saves a plain CSV as Shift-JIS, which is not valid UTF-8, so the strict UTF-8 read fails on it and the second read takes over.
export const decodeSpoolFile = (bytes: ArrayBuffer): string | undefined => {
	try {
		return new TextDecoder("utf-8", { fatal: true }).decode(bytes)
	} catch {
		try {
			return new TextDecoder("shift_jis", { fatal: true }).decode(bytes)
		} catch {
			return undefined
		}
	}
}

export const exportFileName = (today: Date) => `spooled-spools-${format(today, "yyyy-MM-dd")}.csv`

export const importCountsText = (ready: number, skipped: number, errors: number) =>
	`${ready} ready, ${skipped} skipped, ${errors} ${errors === 1 ? "error" : "errors"}`

export const confirmText = (added: number) =>
	`Added ${added} ${added === 1 ? "spool" : "spools"}. ${added === 1 ? "It counts" : "They count"} toward the cash total and the year report on the purchase date.`
