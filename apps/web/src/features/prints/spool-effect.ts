import { type SpoolUse, toHundredths } from "@/features/prints/print-draft"
import { formatGrams } from "@/lib/format"
import type { Spool } from "@/models/spool"
import type { SpoolCharge } from "@/models/spool-charge"

type WeighedSpool = Pick<Spool, "id" | "netGrams" | "remainingGrams">

export type SpoolMove =
	| {
			readonly kind: "moves"
			readonly spoolId: string
			// Positive takes more off the spool and negative gives grams back.
			readonly takenGrams: number
			readonly alreadyUsed: boolean
			readonly fromGrams: number
			readonly toGrams: number
			readonly limit:
				| { readonly kind: "none" }
				| { readonly kind: "empty"; readonly missingGrams: number }
				| { readonly kind: "full"; readonly droppedGrams: number }
	  }
	| { readonly kind: "deleted"; readonly spoolId: string }

const limitOf = (wanted: number, ceiling: number) => {
	if (wanted < 0) return { kind: "empty", missingGrams: -wanted / 100 } as const
	if (wanted > ceiling) return { kind: "full", droppedGrams: (wanted - ceiling) / 100 } as const

	return { kind: "none" } as const
}

const gramsOn = (uses: ReadonlyArray<SpoolUse>, spoolId: string) =>
	toHundredths(uses.find((use) => use.spoolId === spoolId)?.grams ?? 0)

// What a save will do to each spool whose grams change, by the rules of the API's correctCharge.
export const spoolMoves = (
	before: ReadonlyArray<SpoolUse>,
	after: ReadonlyArray<SpoolUse>,
	spools: ReadonlyArray<WeighedSpool>,
	charges: ReadonlyArray<SpoolCharge>,
): ReadonlyArray<SpoolMove> =>
	[...new Set([...before, ...after].map((use) => use.spoolId))].flatMap((spoolId): SpoolMove[] => {
		const usedBefore = gramsOn(before, spoolId)
		const usedAfter = gramsOn(after, spoolId)

		if (usedAfter === usedBefore) return []

		const spool = spools.find((entry) => entry.id === spoolId)

		if (spool === undefined) return [{ kind: "deleted", spoolId }]

		const charge = charges.find((entry) => entry.spoolId === spoolId)
		// A print without a charge counts as having taken its grams.
		const alreadyTaken = charge === undefined ? usedBefore : toHundredths(charge.takenGrams)
		const taken = usedAfter - alreadyTaken
		const weight = toHundredths(spool.remainingGrams)
		const wanted = weight - taken
		const ceiling = Math.max(
			weight,
			toHundredths(spool.netGrams),
			toHundredths(charge?.ceilingGrams ?? 0),
		)

		return [
			{
				kind: "moves",
				spoolId,
				takenGrams: taken / 100,
				alreadyUsed: usedBefore > 0,
				fromGrams: spool.remainingGrams,
				toGrams: Math.min(ceiling, Math.max(0, wanted)) / 100,
				limit: limitOf(wanted, ceiling),
			},
		]
	})

const limitText = (move: Extract<SpoolMove, { kind: "moves" }>) => {
	switch (move.limit.kind) {
		case "none":
			return undefined
		case "empty":
			return `It stops at 0 g, ${formatGrams(move.limit.missingGrams)} short.`
		case "full":
			return `It stops at its full weight, and ${formatGrams(move.limit.droppedGrams)} is not added.`
		default: {
			const exhaustive: never = move.limit

			return exhaustive
		}
	}
}

const weightText = (move: Extract<SpoolMove, { kind: "moves" }>) => {
	const weights = `${formatGrams(move.fromGrams)} to ${formatGrams(move.toGrams)}`

	if (move.takenGrams === 0) return `keeps its weight of ${formatGrams(move.fromGrams)}`
	if (move.takenGrams < 0) return `gets ${formatGrams(-move.takenGrams)} back: ${weights}`

	return `loses ${formatGrams(move.takenGrams)}${move.alreadyUsed ? " more" : ""}: ${weights}`
}

export const moveText = (move: SpoolMove) => {
	switch (move.kind) {
		case "deleted":
			return { change: "is deleted, so only the print changes", limit: undefined }
		case "moves":
			return { change: weightText(move), limit: limitText(move) }
		default: {
			const exhaustive: never = move

			return exhaustive
		}
	}
}
