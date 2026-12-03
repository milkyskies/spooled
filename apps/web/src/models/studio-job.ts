import { type DriverFailure, driverFailureFromApi } from "@/models/driver-failure"
import type { StudioJobEncoded, StudioPresetsEncoded } from "@/services/api/_generated/spooled"

export type StudioSlot = "A1" | "A2" | "A3" | "A4" | "Ext"

export const studioSlots: ReadonlyArray<StudioSlot> = ["A1", "A2", "A3", "A4", "Ext"]

export type StudioOrder =
	| { readonly kind: "presets-import" }
	| { readonly kind: "presets-delete"; readonly name: string }
	| { readonly kind: "slot-set"; readonly slot: StudioSlot; readonly preset: string }

// What a button acts on, without the preset a slot is set to.
export type StudioTarget =
	| { readonly kind: "presets-import" }
	| { readonly kind: "presets-delete"; readonly name: string }
	| { readonly kind: "slot-set"; readonly slot: StudioSlot }

export const targetKey = (target: StudioTarget): string => {
	switch (target.kind) {
		case "presets-import":
			return target.kind
		case "presets-delete":
			return `${target.kind}:${target.name}`
		case "slot-set":
			return `${target.kind}:${target.slot}`
		default: {
			const _exhaustive: never = target

			return _exhaustive
		}
	}
}

export interface StudioJob {
	readonly kind: StudioOrder["kind"]
	readonly state: "pending" | "confirmed" | "failed"
	readonly presets: ReadonlyArray<string>
	readonly slot: StudioSlot | undefined
	readonly error: DriverFailure | undefined
}

export const studioJobFromApi = (dto: StudioJobEncoded): StudioJob => ({
	kind: dto.kind,
	state: dto.state,
	presets: dto.presets,
	slot: dto.slot ?? undefined,
	error: dto.error === null ? undefined : driverFailureFromApi(dto.error),
})

export interface StudioPresets {
	readonly leftOver: ReadonlyArray<string>
}

export const studioPresetsFromApi = (dto: StudioPresetsEncoded): StudioPresets => ({
	leftOver: dto.leftOver,
})

// Whether spooled can reach the Studio driver on the Mac, read from the answer to the presets list.
export type StudioConnection =
	| { readonly kind: "connected"; readonly presets: StudioPresets }
	| { readonly kind: "not-connected" }
	| { readonly kind: "unreadable"; readonly failure: DriverFailure }

// The job a button started: the server keeps one Studio job at a time, so a button owns the latest job only when it asked for the same thing.
export const isJobOf = (job: StudioJob, target: StudioTarget): boolean => {
	switch (target.kind) {
		case "presets-import":
			return job.kind === "presets-import"
		case "presets-delete":
			return job.kind === "presets-delete" && job.presets.includes(target.name)
		case "slot-set":
			return job.kind === "slot-set" && job.slot === target.slot
		default: {
			const _exhaustive: never = target

			return _exhaustive
		}
	}
}

export const orderOfJob = (job: StudioJob): StudioOrder | undefined => {
	switch (job.kind) {
		case "presets-import":
			return { kind: "presets-import" }
		case "presets-delete": {
			const name = job.presets[0]

			return name === undefined ? undefined : { kind: "presets-delete", name }
		}
		case "slot-set": {
			const preset = job.presets[0]

			return job.slot === undefined || preset === undefined
				? undefined
				: { kind: "slot-set", slot: job.slot, preset }
		}
		default: {
			const _exhaustive: never = job.kind

			return _exhaustive
		}
	}
}
