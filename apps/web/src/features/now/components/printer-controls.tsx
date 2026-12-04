import { useQuery } from "@tanstack/react-query"
import { ListX, Pause, Play, Square } from "lucide-react"
import { useState } from "react"
import { SkipObjectsSheet } from "@/features/now/components/skip-objects-sheet"
import {
	canSkip,
	failedCommand,
	notSetUp,
	pendingCommand,
	pendingWords,
	printButtons,
} from "@/features/now/printer-control-wording"
import { Button } from "@/features/shared/ui/button"
import { canRetry, failureText } from "@/models/failure"
import type { PrinterOrder } from "@/models/printer-command"
import type { PrinterStatus } from "@/models/printer-status"
import { failureOfError } from "@/services/api/api-failure"
import { getPrinterControlQueryOptions } from "@/services/api/printer/get-printer-control-query-options"
import { useSendPrinterCommand } from "@/services/api/printer/use-send-printer-command"
import { PrinterSettings } from "./printer-settings"

const buttonLabel = { pause: "Pause", resume: "Resume", stop: "Stop" } as const

const buttonIcon = { pause: Pause, resume: Play, stop: Square } as const

// These show their pending words on their own button. Every other command shows them in a status line.
const buttonKinds: ReadonlySet<string> = new Set(["pause", "resume", "stop", "skip-objects"])

type Asking = "stop" | "skip" | undefined

interface PrinterControlsProps {
	status: PrinterStatus
}

export function PrinterControls(props: PrinterControlsProps) {
	// The card must show while control loads or fails, so this never suspends.
	const { data: control } = useQuery(getPrinterControlQueryOptions())
	const send = useSendPrinterCommand()
	const [asking, setAsking] = useState<Asking>(undefined)

	const state = props.status.state
	const pending = pendingCommand(control)
	const failed = failedCommand(control, state)
	const setUp = control?.setUp ?? false
	const busy = pending !== undefined || send.isPending
	const disabled = !setUp || busy

	if (state === "offline") return null

	const go = (order: PrinterOrder) => {
		setAsking(undefined)
		send.mutate(order)
	}

	return (
		<section aria-label="Printer controls" className="flex flex-col gap-2">
			<div className="flex flex-wrap items-center gap-2">
				{printButtons(state).map((kind) => {
					const Icon = buttonIcon[kind]

					return (
						<Button
							key={kind}
							variant={kind === "stop" ? "destructive" : "outline"}
							disabled={disabled}
							onClick={() => (kind === "stop" ? setAsking("stop") : go({ kind }))}
						>
							<Icon />
							{pending?.order.kind === kind ? pendingWords(pending) : buttonLabel[kind]}
						</Button>
					)
				})}
				{canSkip(state) && (
					<Button
						variant="outline"
						disabled={disabled}
						onClick={() => setAsking(asking === "skip" ? undefined : "skip")}
					>
						<ListX />
						{pending?.order.kind === "skip-objects" ? pendingWords(pending) : "Skip objects"}
					</Button>
				)}
			</div>
			{!setUp && <p className="text-sm text-muted-foreground">{notSetUp}</p>}
			<PrinterSettings status={props.status} disabled={disabled} send={go} />
			{pending !== undefined && !buttonKinds.has(pending.order.kind) && (
				<p role="status" className="text-sm text-muted-foreground">
					{pendingWords(pending)}
				</p>
			)}
			{asking === "stop" && (
				<div role="alertdialog" aria-label="Stop the print" className="flex flex-col gap-2">
					<p className="text-sm">
						Stop {props.status.plate ?? "this print"}
						{props.status.progressPercent === undefined
							? ""
							: ` at ${props.status.progressPercent}%`}
						? This cannot be undone.
					</p>
					<div className="flex gap-2">
						<Button onClick={() => setAsking(undefined)}>Keep printing</Button>
						<Button variant="destructive" onClick={() => go({ kind: "stop" })}>
							Stop and cancel this print
						</Button>
					</div>
				</div>
			)}
			{asking === "skip" && !disabled && (
				<SkipObjectsSheet
					onSkip={(objectIds) => go({ kind: "skip-objects", objectIds })}
					onClose={() => setAsking(undefined)}
				/>
			)}
			{failed !== undefined && !busy && (
				<div role="alert" className="flex flex-col items-start gap-1 text-sm text-late">
					<p className="font-medium">{failed.error?.message ?? "The command did not go through"}</p>
					{failed.error?.fix !== undefined && <p>{failed.error.fix}</p>}
					{failed.error !== undefined && canRetry(failed.error) && (
						<Button size="sm" variant="outline" onClick={() => go(failed.order)}>
							Retry
						</Button>
					)}
				</div>
			)}
			{send.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{failureText(failureOfError(send.error))}
				</p>
			)}
		</section>
	)
}
