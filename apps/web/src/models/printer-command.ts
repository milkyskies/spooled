import type { Failure } from "@/models/failure"
import type {
	PrinterCommandEncoded,
	PrinterControlStatusEncoded,
} from "@/services/api/_generated/spooled"

export type ButtonKind = "pause" | "resume" | "stop"

export type PrinterCommandKind = ButtonKind | "skip-objects"

export type ObjectIds = readonly [number, ...Array<number>]

export type PrinterOrder =
	| { readonly kind: ButtonKind }
	| { readonly kind: "skip-objects"; readonly objectIds: ObjectIds }

export interface PrinterCommand {
	readonly kind: PrinterCommandKind
	readonly objectIds: ReadonlyArray<number>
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
	state: dto.state,
	error: dto.error ?? undefined,
})

export const printerControlFromApi = (dto: PrinterControlStatusEncoded): PrinterControl => ({
	setUp: dto.setUp,
	command: dto.command === null ? undefined : printerCommandFromApi(dto.command),
})

// Undefined for a skip that names no objects, which spooled never sends.
export const orderOf = (command: PrinterCommand): PrinterOrder | undefined => {
	if (command.kind !== "skip-objects") return { kind: command.kind }

	const [first, ...rest] = command.objectIds

	return first === undefined ? undefined : { kind: command.kind, objectIds: [first, ...rest] }
}
