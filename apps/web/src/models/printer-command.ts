import type {
	PrinterCommandEncoded,
	PrinterControlStatusEncoded,
} from "@/services/api/_generated/spooled"

export type PrinterCommandKind = "pause" | "resume" | "stop" | "light"

export type PrinterOrder =
	| { readonly kind: "pause" | "resume" | "stop" }
	| { readonly kind: "light"; readonly on: boolean }

export interface PrinterCommand {
	readonly kind: PrinterCommandKind
	readonly lightOn: boolean | undefined
	readonly state: "pending" | "confirmed" | "failed"
	readonly reason: string | undefined
}

export interface PrinterControl {
	readonly setUp: boolean
	readonly command: PrinterCommand | undefined
}

export const printerCommandFromApi = (dto: PrinterCommandEncoded): PrinterCommand => ({
	kind: dto.kind,
	lightOn: dto.lightOn ?? undefined,
	state: dto.state,
	reason: dto.reason ?? undefined,
})

export const printerControlFromApi = (dto: PrinterControlStatusEncoded): PrinterControl => ({
	setUp: dto.setUp,
	command: dto.command === null ? undefined : printerCommandFromApi(dto.command),
})

export const orderOf = (command: PrinterCommand): PrinterOrder =>
	command.kind === "light"
		? { kind: "light", on: command.lightOn ?? false }
		: { kind: command.kind }
