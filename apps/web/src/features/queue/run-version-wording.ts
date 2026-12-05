import { format } from "date-fns"
import type { RunVersion } from "@/models/queue-entry"

export const modelChangedText = "Model changed: slice again first"

export const slicedAtText = (at: Date) => format(at, "d MMM HH:mm")

// The hash names the file. Eight characters tell two slices of one plate apart.
export const shortHash = (hash: string) => hash.slice(0, 8)

export const isBehind = (version: RunVersion) => version.number < version.newestNumber

export const runVersionText = (version: RunVersion) =>
	isBehind(version)
		? `v${version.number} · v${version.newestNumber} exists`
		: `v${version.number} · sliced ${slicedAtText(version.slicedAt)}`

export const olderVersionQuestion = (version: RunVersion) =>
	`Print v${version.number}? v${version.newestNumber} exists`
