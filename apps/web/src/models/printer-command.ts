import type { Failure } from "@/models/failure"
import type { StudioSlot } from "@/models/studio-job"
import type {
	PrinterCommandEncoded,
	PrinterControlStatusEncoded,
} from "@/services/api/_generated/spooled"

export type ButtonKind = "pause" | "resume" | "stop"

export type FeedCommandKind = "slot-load" | "slot-unload"

export type PrinterCommandKind = ButtonKind | "skip-objects" | FeedCommandKind

export type ObjectIds = readonly [number, ...Array<number>]

export type PrinterOrder =
	| { readonly kind: ButtonKind }
	| { readonly kind: "skip-objects"; readonly objectIds: ObjectIds }
	| { readonly kind: FeedCommandKind; readonly slot: StudioSlot }

export interface PrinterCommand {
	readonly kind: PrinterCommandKind
	readonly objectIds: ReadonlyArray<number>
	// The slot of a slot-load or slot-unload.
	readonly slot: StudioSlot | undefined
	readonly state: "pending" | "confirmed" | "failed"
	readonly error: Failure | undefined
}

export interface PrinterControl {
	readonly setUp: boolean
	readonly command: PrinterCommand | undefined
}

export const printerCommandFromApi = (dto: PrinterCommandEncoded): PrinterCommand => ({
	kind: dto.kind,
	objectIds: dto.objectIds,
	slot: dto.slot ?? undefined,
	state: dto.state,
	error: dto.error ?? undefined,
})

export const printerControlFromApi = (dto: PrinterControlStatusEncoded): PrinterControl => ({
	setUp: dto.setUp,
	command: dto.command === null ? undefined : printerCommandFromApi(dto.command),
})

export const isFeedKind = (kind: PrinterCommandKind): kind is FeedCommandKind =>
	kind === "slot-load" || kind === "slot-unload"

// Undefined for a skip that names no objects, or a load or unload without its slot, which spooled never sends.
export const orderOf = (command: PrinterCommand): PrinterOrder | undefined => {
	const { kind, slot } = command

	if (isFeedKind(kind)) return slot === undefined ? undefined : { kind, slot }

	if (kind !== "skip-objects") return { kind }

	const [first, ...rest] = command.objectIds

	return first === undefined ? undefined : { kind, objectIds: [first, ...rest] }
}
