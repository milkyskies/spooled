import { type DriverFailure, driverFailureFromApi } from "@/models/driver-failure"
import type {
	PrinterCommandEncoded,
	PrinterControlStatusEncoded,
} from "@/services/api/_generated/spooled"

export type PrinterCommandKind = "pause" | "resume" | "stop"

export type PrinterOrder = { readonly kind: PrinterCommandKind }

export interface PrinterCommand {
	readonly kind: PrinterCommandKind
	readonly state: "pending" | "confirmed" | "failed"
	readonly error: DriverFailure | undefined
}

export interface PrinterControl {
	readonly setUp: boolean
	readonly command: PrinterCommand | undefined
}

export const printerCommandFromApi = (dto: PrinterCommandEncoded): PrinterCommand => ({
	kind: dto.kind,
	state: dto.state,
	error: dto.error === null ? undefined : driverFailureFromApi(dto.error),
})

export const printerControlFromApi = (dto: PrinterControlStatusEncoded): PrinterControl => ({
	setUp: dto.setUp,
	command: dto.command === null ? undefined : printerCommandFromApi(dto.command),
})

export const orderOf = (command: PrinterCommand): PrinterOrder => ({ kind: command.kind })
