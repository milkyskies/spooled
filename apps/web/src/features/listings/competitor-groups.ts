import type { CompetitorSnapshot } from "@/models/competitor-snapshot"

export interface CompetitorListing {
	readonly url: string
	readonly shopName: string
	// Newest first.
	readonly history: ReadonlyArray<CompetitorSnapshot>
}

// The same web address is the same competitor listing, so its snapshots become one history.
export const groupByCompetitor = (
	snapshots: ReadonlyArray<CompetitorSnapshot>,
): ReadonlyArray<CompetitorListing> =>
	[...new Set(snapshots.map((snapshot) => snapshot.url))]
		.map((url) => {
			const history = snapshots
				.filter((snapshot) => snapshot.url === url)
				.toSorted((left, right) => right.takenAt.getTime() - left.takenAt.getTime())

			return { url, shopName: history[0]?.shopName ?? "", history }
		})
		.toSorted(
			(left, right) =>
				(right.history[0]?.takenAt.getTime() ?? 0) - (left.history[0]?.takenAt.getTime() ?? 0),
		)

// The change since the snapshot before this one. None for the first snapshot of a listing.
export const priceChange = (history: ReadonlyArray<CompetitorSnapshot>, index: number) => {
	const current = history[index]
	const before = history[index + 1]

	return current === undefined || before === undefined
		? undefined
		: current.priceYen - before.priceYen
}

// One address per line, because that is how a phone pastes a list.
export const imageUrlsOf = (text: string): string[] =>
	text
		.split(/\s+/u)
		.map((line) => line.trim())
		.filter((line) => line !== "")
