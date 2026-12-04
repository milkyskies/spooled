import type { Failure } from "@/models/failure"
import type { StudioSlot } from "@/models/studio-job"
import type {
	PrinterCommandEncoded,
	PrinterControlStatusEncoded,
} from "@/services/api/_generated/spooled"

export type SpeedLevel = "silent" | "standard" | "sport" | "ludicrous"

export type HeaterName = "left-nozzle" | "right-nozzle" | "bed" | "chamber"

export type FanName = "part" | "left-aux" | "right-aux" | "exhaust"

export type ButtonKind = "pause" | "resume" | "stop"

export type FeedCommandKind = "slot-load" | "slot-unload"

export type ObjectIds = readonly [number, ...Array<number>]

export type PrinterOrder =
	| { readonly kind: ButtonKind }
	| { readonly kind: "skip-objects"; readonly objectIds: ObjectIds }
	| { readonly kind: "slot-load"; readonly slot: StudioSlot }
	| { readonly kind: "slot-unload"; readonly slot: StudioSlot }
	| { readonly kind: "speed"; readonly level: SpeedLevel }
	| { readonly kind: "temperature"; readonly heater: HeaterName; readonly targetC: number }

// The orders the app sends. A load is never sent from the app, because a print loads the slot it needs by itself; an assistant's load still shows as a PrinterOrder.
export type SentOrder = Exclude<PrinterOrder, { readonly kind: "slot-load" }>

export interface PrinterCommand {
	readonly order: PrinterOrder
	readonly state: "pending" | "confirmed" | "failed"
	readonly error: Failure | undefined
}

export interface PrinterControl {
	readonly setUp: boolean
	readonly command: PrinterCommand | undefined
}

export const printerCommandFromApi = (dto: PrinterCommandEncoded): PrinterCommand => ({
	order: dto.order,
	state: dto.state,
	error: dto.error ?? undefined,
})

export const printerControlFromApi = (dto: PrinterControlStatusEncoded): PrinterControl => ({
	setUp: dto.setUp,
	command: dto.command === null ? undefined : printerCommandFromApi(dto.command),
})

export type FeedOrder = Extract<PrinterOrder, { readonly kind: FeedCommandKind }>

export const isFeedOrder = (order: PrinterOrder): order is FeedOrder =>
	order.kind === "slot-load" || order.kind === "slot-unload"
