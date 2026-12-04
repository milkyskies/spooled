import type { Failure } from "@/models/failure"
import type { StudioJobEncoded, StudioPresetsEncoded } from "@/services/api/_generated/spooled"

export type StudioSlot = "A1" | "A2" | "A3" | "A4" | "Ext"

export const studioSlots: ReadonlyArray<StudioSlot> = ["A1", "A2", "A3", "A4", "Ext"]

// What a slot is set to: a preset by the name Studio shows, or a spool, whose preset spooled picks and whose place it records.
export type SlotFilament =
	| { readonly kind: "preset"; readonly preset: string }
	| { readonly kind: "spool"; readonly spoolId: string }

export type StudioOrder =
	| { readonly kind: "presets-import" }
	| { readonly kind: "presets-delete"; readonly name: string }
	| { readonly kind: "slot-set"; readonly slot: StudioSlot; readonly filament: SlotFilament }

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
	// The spool a slot-set named, which spooled also recorded in the slot.
	readonly spoolId: string | undefined
	readonly error: Failure | undefined
}

export const studioJobFromApi = (dto: StudioJobEncoded): StudioJob => ({
	kind: dto.kind,
	state: dto.state,
	presets: dto.presets,
	slot: dto.slot ?? undefined,
	spoolId: dto.readBack?.spoolId ?? undefined,
	error: dto.error ?? undefined,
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
	| { readonly kind: "unreadable"; readonly failure: Failure }

// Studio's names for the slots spooled stores as ams1-1 to ams1-4 and external.
export const studioSlotOf = (slotName: string): StudioSlot | undefined => {
	switch (slotName) {
		case "ams1-1":
			return "A1"
		case "ams1-2":
			return "A2"
		case "ams1-3":
			return "A3"
		case "ams1-4":
			return "A4"
		case "external":
			return "Ext"
		default:
			return undefined
	}
}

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

			if (job.slot === undefined) return undefined

			if (job.spoolId !== undefined)
				return {
					kind: "slot-set",
					slot: job.slot,
					filament: { kind: "spool", spoolId: job.spoolId },
				}

			return preset === undefined
				? undefined
				: { kind: "slot-set", slot: job.slot, filament: { kind: "preset", preset } }
		}
		default: {
			const _exhaustive: never = job.kind

			return _exhaustive
		}
	}
}
