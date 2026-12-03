import { type UnmetCheck, unmetChecks } from "@/features/shared/readiness"
import type { QueueEntry } from "@/models/queue-entry"

// A run the owner started with "Print anyway" goes past checks they decided on, so the card no longer calls it not ready.
export interface PrintingChecks {
	readonly kind: "not-ready" | "waived"
	readonly id: string
	readonly title: string
	readonly checks: ReadonlyArray<UnmetCheck>
}

export const printingChecks = (entries: ReadonlyArray<QueueEntry>): ReadonlyArray<PrintingChecks> =>
	entries.flatMap(({ id, title, status, readiness, printAnyway }) =>
		status === "printing" && readiness && !readiness.ready
			? [
					{
						kind: printAnyway ? "waived" : "not-ready",
						id,
						title,
						checks: unmetChecks(readiness),
					},
				]
			: [],
	)

export const waivedTitle = ({ title, checks }: PrintingChecks): string =>
	`${title} is printing past ${checks.length} ${checks.length === 1 ? "check" : "checks"} you waived`
