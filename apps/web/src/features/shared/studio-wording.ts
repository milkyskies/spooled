import { canRetry, type DriverFailure } from "@/models/driver-failure"
import {
	isJobOf,
	type StudioConnection,
	type StudioJob,
	type StudioOrder,
	type StudioSlot,
	type StudioTarget,
	targetKey,
} from "@/models/studio-job"

export const notConnected = "Bambu Studio on the Mac is not connected"

export const slotWords = (slot: StudioSlot) => (slot === "Ext" ? "the external spool" : slot)

export const slotTitle = (slot: StudioSlot) => (slot === "Ext" ? "External spool" : slot)

export const pendingWords = (target: StudioTarget): string => {
	switch (target.kind) {
		case "presets-import":
			return "Syncing…"
		case "presets-delete":
			return "Removing…"
		case "slot-set":
			return `Setting ${slotWords(target.slot)}…`
		default: {
			const _exhaustive: never = target

			return _exhaustive
		}
	}
}

export const doneWords = (job: StudioJob): string => {
	const preset = job.presets[0] ?? ""

	switch (job.kind) {
		case "presets-import":
			return "Presets synced to Studio"
		case "presets-delete":
			return `Removed ${preset} from Studio`
		case "slot-set":
			return `${slotTitle(job.slot ?? "Ext")} is set to ${preset}`
		default: {
			const _exhaustive: never = job.kind

			return _exhaustive
		}
	}
}

export type StudioButtonState =
	| { readonly kind: "hidden" }
	| { readonly kind: "ready"; readonly disabled: boolean }
	| { readonly kind: "pending" }
	| { readonly kind: "done"; readonly words: string }
	| { readonly kind: "failed"; readonly failure: DriverFailure; readonly retry: boolean }
	| { readonly kind: "refused"; readonly words: string }

export interface StudioSnapshot {
	readonly connection: StudioConnection | undefined
	readonly job: StudioJob | null | undefined
	// The order the app is sending right now, before the server answers with its job.
	readonly sending: StudioOrder | undefined
	// The order the server refused last, with its words.
	readonly refusal: { readonly order: StudioOrder; readonly words: string } | undefined
}

const sameTarget = (a: StudioTarget, b: StudioTarget) => targetKey(a) === targetKey(b)

// The server runs one Studio job at a time, so every button waits while any job runs, and only the button that asked shows the job's outcome.
export const buttonState = (target: StudioTarget, snapshot: StudioSnapshot): StudioButtonState => {
	const { connection, job, sending, refusal } = snapshot

	if (connection?.kind === "not-connected") return { kind: "hidden" }

	if (sending !== undefined && sameTarget(sending, target)) return { kind: "pending" }

	const busy = sending !== undefined || job?.state === "pending"

	if (job != null && isJobOf(job, target)) {
		if (job.state === "pending") return { kind: "pending" }

		if (job.state === "confirmed" && !busy) return { kind: "done", words: doneWords(job) }

		if (job.error !== undefined && !busy)
			return { kind: "failed", failure: job.error, retry: canRetry(job.error) }
	}

	if (refusal !== undefined && sameTarget(refusal.order, target) && !busy)
		return { kind: "refused", words: refusal.words }

	return { kind: "ready", disabled: busy || connection === undefined }
}

// A failure in plain words: DriverUnreachable says the Mac is not connected rather than the driver's own text.
export const failureWords = (failure: DriverFailure) =>
	failure.kind === "DriverUnreachable" ? notConnected : failure.message
