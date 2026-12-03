import { format } from "date-fns"
import { Result } from "effect"

// Japanese Excel saves a plain CSV as Shift-JIS, which is not valid UTF-8, so the strict UTF-8 read fails on it and the second read takes over.
const decodeAs = (encoding: string, bytes: ArrayBuffer) =>
	Result.try(() => new TextDecoder(encoding, { fatal: true }).decode(bytes))

export const decodeSpoolFile = (bytes: ArrayBuffer): string | undefined =>
	Result.getOrUndefined(Result.orElse(decodeAs("utf-8", bytes), () => decodeAs("shift_jis", bytes)))

export const exportFileName = (today: Date) => `spooled-spools-${format(today, "yyyy-MM-dd")}.csv`

export const importCountsText = (ready: number, skipped: number, errors: number) =>
	`${ready} ready, ${skipped} skipped, ${errors} ${errors === 1 ? "error" : "errors"}`

export const confirmText = (added: number) =>
	`Added ${added} ${added === 1 ? "spool" : "spools"}. ${added === 1 ? "It counts" : "They count"} toward the cash total and the year report on the purchase date.`
