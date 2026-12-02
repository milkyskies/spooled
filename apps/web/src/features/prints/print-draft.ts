import { japanInput } from "@/lib/format"
import type { PrintJob, PrintOutcome } from "@/models/print-job"
import type { PrintCorrection } from "@/services/api/print-job/use-correct-print"

export interface SpoolDraft {
	// Tells two new rows apart.
	readonly row: string
	readonly spoolId: string
	readonly grams: string
}

// What the form holds. An empty text means not known.
export interface PrintDraft {
	readonly outcome: PrintOutcome
	readonly failureReason: string
	readonly spools: ReadonlyArray<SpoolDraft>
	readonly startedAt: string
	readonly finishedAt: string
	readonly minutes: string
	readonly leftNozzleKey: string
	readonly rightNozzleKey: string
	readonly bedKey: string
	readonly notes: string
	readonly detailsComplete: boolean
}

export type DraftField = keyof PrintDraft

export interface SpoolUse {
	readonly spoolId: string
	readonly grams: number
}

export interface DraftProblems {
	// By row.
	readonly spools: ReadonlyMap<string, string>
	readonly startedAt: string | undefined
	readonly minutes: string | undefined
}

const highestMinutes = 2_147_483_647

const highestGrams = 99_999_999.99

// The API stores grams in whole hundredths.
export const toHundredths = (grams: number) => Math.round(grams * 100)

export const draftOf = (job: PrintJob): PrintDraft => ({
	outcome: job.outcome,
	failureReason: job.failureReason ?? "",
	spools: job.spools.map(({ spoolId, grams }) => ({
		row: spoolId,
		spoolId,
		grams: String(grams),
	})),
	startedAt: japanInput(job.startedAt),
	finishedAt: job.finishedAt === undefined ? "" : japanInput(job.finishedAt),
	minutes: job.minutes === undefined ? "" : String(job.minutes),
	leftNozzleKey: job.leftNozzleKey ?? "",
	rightNozzleKey: job.rightNozzleKey ?? "",
	bedKey: job.bedKey ?? "",
	notes: job.notes ?? "",
	detailsComplete: !job.needsDetails,
})

const isGrams = (text: string) =>
	/^\d+([.,]\d+)?$/.test(text.trim()) &&
	toHundredths(gramsIn(text)) >= 1 &&
	gramsIn(text) <= highestGrams

// Some keyboards type the decimal point as a comma.
const gramsIn = (text: string) => Number(text.trim().replace(",", "."))

// The rows with a spool and grams that can be saved.
export const spoolUses = (spools: ReadonlyArray<SpoolDraft>): ReadonlyArray<SpoolUse> =>
	spools
		.filter((spool) => spool.spoolId !== "" && isGrams(spool.grams))
		.map((spool) => ({
			spoolId: spool.spoolId,
			grams: toHundredths(gramsIn(spool.grams)) / 100,
		}))

// The grams of all rows together, so a print on two spools shows what the split adds up to.
export const totalGrams = (spools: ReadonlyArray<SpoolDraft>) =>
	spoolUses(spools).reduce((sum, use) => sum + toHundredths(use.grams), 0) / 100

const spoolProblem = (spool: SpoolDraft, spools: ReadonlyArray<SpoolDraft>) => {
	if (spool.spoolId === "") return "Choose a spool."
	if (spools.some((other) => other.row !== spool.row && other.spoolId === spool.spoolId)) {
		return "This spool is listed twice."
	}

	return isGrams(spool.grams) ? undefined : "Type grams above 0, such as 12.34."
}

export const problemsOf = (draft: PrintDraft): DraftProblems => {
	const minutes = draft.minutes.trim()
	const minutesFit = /^\d*$/.test(minutes) && Number(minutes) <= highestMinutes

	return {
		spools: new Map(
			draft.spools.flatMap((spool) => {
				const problem = spoolProblem(spool, draft.spools)

				return problem === undefined ? [] : [[spool.row, problem] as const]
			}),
		),
		startedAt: draft.startedAt === "" ? "A print needs a start." : undefined,
		minutes: minutesFit ? undefined : "Type whole minutes, or nothing when they are not known.",
	}
}

export const isValid = (problems: DraftProblems) =>
	problems.spools.size === 0 && problems.startedAt === undefined && problems.minutes === undefined

const sameSpools = (left: ReadonlyArray<SpoolDraft>, right: ReadonlyArray<SpoolDraft>) => {
	const texts = (spools: ReadonlyArray<SpoolDraft>) =>
		spools
			.map((spool) => {
				const grams = isGrams(spool.grams) ? toHundredths(gramsIn(spool.grams)) : spool.grams

				return `${spool.spoolId} ${grams}`
			})
			.toSorted()
			.join("\n")

	return texts(left) === texts(right)
}

const sameField = (field: DraftField, left: PrintDraft, right: PrintDraft) => {
	switch (field) {
		case "spools":
			return sameSpools(left.spools, right.spools)
		case "outcome":
		case "detailsComplete":
			return left[field] === right[field]
		case "failureReason":
		case "startedAt":
		case "finishedAt":
		case "minutes":
		case "leftNozzleKey":
		case "rightNozzleKey":
		case "bedKey":
		case "notes":
			return left[field].trim() === right[field].trim()
		default: {
			const exhaustive: never = field

			return exhaustive
		}
	}
}

const orNull = (text: string) => (text.trim() === "" ? null : text.trim())

const atJapan = (input: string) => `${input}${input.length === 16 ? ":00" : ""}+09:00`

// Only the fields that changed, so a save leaves every other field of the print alone.
export const correctionOf = (
	seen: PrintJob,
	draft: PrintDraft,
	changeSpoolWeights: boolean,
): PrintCorrection | undefined => {
	const before = draftOf(seen)
	const changed = (field: DraftField) => !sameField(field, before, draft)

	const correction: PrintCorrection = {
		...(changed("outcome") && { outcome: draft.outcome }),
		...(changed("failureReason") && { failureReason: orNull(draft.failureReason) }),
		...(changed("spools") && { filaments: [...spoolUses(draft.spools)], changeSpoolWeights }),
		...(changed("startedAt") && { startedAt: atJapan(draft.startedAt) }),
		...(changed("finishedAt") && {
			finishedAt: draft.finishedAt === "" ? null : atJapan(draft.finishedAt),
		}),
		...(changed("minutes") && {
			minutes: draft.minutes.trim() === "" ? null : Number(draft.minutes),
		}),
		...(changed("leftNozzleKey") && { leftNozzleKey: orNull(draft.leftNozzleKey) }),
		...(changed("rightNozzleKey") && { rightNozzleKey: orNull(draft.rightNozzleKey) }),
		...(changed("bedKey") && { bedKey: orNull(draft.bedKey) }),
		...(changed("notes") && { notes: orNull(draft.notes) }),
		...(seen.needsDetails && draft.detailsComplete && { needsReview: false as const }),
	}

	return Object.keys(correction).length === 0 ? undefined : correction
}

// The fields somebody else changed since the form opened, where the form now says something else than the print.
export const newerFields = (
	opened: PrintJob,
	latest: PrintJob,
	draft: PrintDraft,
): ReadonlySet<DraftField> => {
	const before = draftOf(opened)
	const after = draftOf(latest)
	const fields: ReadonlyArray<DraftField> = [
		"outcome",
		"failureReason",
		"spools",
		"startedAt",
		"finishedAt",
		"minutes",
		"leftNozzleKey",
		"rightNozzleKey",
		"bedKey",
		"notes",
		"detailsComplete",
	]

	return new Set(
		fields.filter((field) => !sameField(field, before, after) && !sameField(field, draft, after)),
	)
}

// Takes the newer values, and keeps what was typed.
export const rebase = (draft: PrintDraft, seen: PrintJob, latest: PrintJob): PrintDraft => {
	const before = draftOf(seen)
	const after = draftOf(latest)
	const keep = <Field extends DraftField>(field: Field): PrintDraft[Field] =>
		sameField(field, before, draft) ? after[field] : draft[field]

	return {
		outcome: keep("outcome"),
		failureReason: keep("failureReason"),
		spools: keep("spools"),
		startedAt: keep("startedAt"),
		finishedAt: keep("finishedAt"),
		minutes: keep("minutes"),
		leftNozzleKey: keep("leftNozzleKey"),
		rightNozzleKey: keep("rightNozzleKey"),
		bedKey: keep("bedKey"),
		notes: keep("notes"),
		detailsComplete: keep("detailsComplete"),
	}
}
