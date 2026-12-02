import type { OwedRun } from "@/models/owed-prints"

export interface PlateCount {
	readonly plateId: string
	readonly plateName: string
	readonly designSlug: string
	readonly count: number
}

// The runs of each plate in the order the plate first appears, which is the order the planner lists them in.
export const countByPlate = (runs: ReadonlyArray<OwedRun>): ReadonlyArray<PlateCount> =>
	runs.reduce<ReadonlyArray<PlateCount>>((counts, run) => {
		const known = counts.find((entry) => entry.plateId === run.plateId)

		return known === undefined
			? [
					...counts,
					{
						plateId: run.plateId,
						plateName: run.plateName,
						designSlug: run.designSlug,
						count: 1,
					},
				]
			: counts.map((entry) =>
					entry.plateId === run.plateId ? { ...entry, count: entry.count + 1 } : entry,
				)
	}, [])

export const runsForOrder = (runs: ReadonlyArray<OwedRun>, orderId: string) =>
	runs.filter((run) => run.orderId === orderId)

const runsText = (count: number) => (count === 1 ? "1 run" : `${count} runs`)

export const owedHeadline = (runs: ReadonlyArray<OwedRun>) =>
	runs.length === 0 ? "Nothing is owed" : `${runsText(runs.length)} owed`

export const plateCountText = ({ plateName, count }: PlateCount) => `${count} × ${plateName}`

export const queueQuestion = (runs: ReadonlyArray<OwedRun>) => `Queue ${runsText(runs.length)}?`

// What the server added can differ from the preview, so the owner is told the number that was added.
export const queuedText = (added: number) =>
	added === 0 ? "Nothing was added, the queue already covers it." : `${runsText(added)} added.`
