import type { OwedRun } from "@/models/owed-prints"

export interface PlateCount {
	readonly plateId: string
	readonly plateName: string
	readonly designSlug: string
	readonly count: number
}

// The runs of each plate in the order the plate first appears, which is the order the planner lists them in.
export const countByPlate = (runs: ReadonlyArray<OwedRun>): ReadonlyArray<PlateCount> => {
	const counts = new Map<string, PlateCount>()

	for (const run of runs) {
		const known = counts.get(run.plateId)

		counts.set(run.plateId, {
			plateId: run.plateId,
			plateName: run.plateName,
			designSlug: run.designSlug,
			count: (known?.count ?? 0) + 1,
		})
	}

	return [...counts.values()]
}

export const runsForOrder = (runs: ReadonlyArray<OwedRun>, orderId: string) =>
	runs.filter((run) => run.orderId === orderId)

const runsText = (count: number) => (count === 1 ? "1 run" : `${count} runs`)

export const owedHeadline = (runs: ReadonlyArray<OwedRun>, unplanned: ReadonlyArray<unknown>) => {
	if (runs.length > 0) return `${runsText(runs.length)} owed`

	return unplanned.length > 0 ? "Nothing to queue" : "Nothing is owed"
}

export const cancelledRunNote =
	"A run you cancelled is offered again while its order still needs the item. To stop it, cancel or ship the order, or lower the stock target."

export const plateCountText = ({ plateName, count }: PlateCount) => `${count} × ${plateName}`

export const queueQuestion = (runs: ReadonlyArray<OwedRun>) => `Queue ${runsText(runs.length)}?`

// What the server added can differ from the preview, so the owner is told the number that was added.
export const queuedText = (added: number) =>
	added === 0 ? "Nothing was added, the queue already covers it." : `${runsText(added)} added.`
