import { format } from "date-fns"
import type { PresetDifference, PresetSyncStatus } from "@/models/preset-sync"

// waiting is a sync that tries again by itself; problem needs someone to do what fix says.
export type PresetSyncLine =
	| { readonly kind: "fine"; readonly words: string }
	| { readonly kind: "waiting"; readonly words: string }
	| { readonly kind: "problem"; readonly words: string; readonly fix: string | undefined }

const changedWords = (differences: ReadonlyArray<PresetDifference>) => {
	const [first, ...rest] = differences

	if (first === undefined) return "presets changed"

	if (rest.length === 0) return `${first.preset} changed`

	return `${first.preset} and ${rest.length} more changed`
}

// The one line the Shelf screen shows about Studio's presets. Undefined before the first check, or on a server without printer control.
export const presetSyncLine = (status: PresetSyncStatus): PresetSyncLine | undefined => {
	switch (status.state) {
		case "unchecked":
			return undefined
		case "checking":
			return { kind: "fine", words: "Studio presets: checking…" }
		case "in-sync":
			return {
				kind: "fine",
				words:
					status.checkedAt === undefined
						? "Studio presets: in sync"
						: `Studio presets: in sync · checked ${format(status.checkedAt, "HH:mm")}`,
			}
		case "syncing":
			return { kind: "fine", words: `Out of date: ${changedWords(status.differences)} · syncing…` }
		case "failed": {
			if (status.lastFailure === undefined) return undefined

			const { failure, waiting } = status.lastFailure

			if (failure.kind === "DriverUnreachable")
				return { kind: "waiting", words: "Mac asleep, will sync when it wakes" }

			if (waiting)
				return { kind: "waiting", words: `${failure.message}, will sync on the next try` }

			return { kind: "problem", words: failure.message, fix: failure.fix }
		}
		default: {
			const _exhaustive: never = status.state

			return _exhaustive
		}
	}
}

export const leftOverWords = (count: number) =>
	count === 1 ? "1 left-over preset in Studio" : `${count} left-over presets in Studio`
