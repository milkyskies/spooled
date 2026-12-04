import { addMinutes, differenceInSeconds } from "date-fns"
import { formatJapanClock } from "@/lib/format"
import type { PrinterStatus } from "@/models/printer-status"

const staleSeconds = 60

// Undefined while paused, because a paused print has no end, and when the printer has not reported a time left.
export const printEndWording = (status: PrinterStatus, now: Date = new Date()) => {
	if (status.state !== "printing") return undefined
	if (status.remainingMinutes === undefined || status.updatedAt === undefined) return undefined

	const end = addMinutes(status.updatedAt, status.remainingMinutes)
	const speedChanged = status.speed !== undefined && status.speed !== "standard"
	const stale = differenceInSeconds(now, status.updatedAt) > staleSeconds
	const about = speedChanged || stale ? "about " : ""

	return `ends ${about}${formatJapanClock(end, now)}`
}
