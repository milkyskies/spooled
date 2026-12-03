import { Switch } from "@base-ui/react/switch"
import { useQuery } from "@tanstack/react-query"
import { Lightbulb, Pause, Play, Square } from "lucide-react"
import { useState } from "react"
import {
	failedCommand,
	notSetUp,
	pendingCommand,
	pendingWords,
	printButtons,
} from "@/features/now/printer-control-wording"
import { Button } from "@/features/shared/ui/button"
import { orderOf, type PrinterOrder } from "@/models/printer-command"
import type { PrinterStatus } from "@/models/printer-status"
import { getPrinterControlQueryOptions } from "@/services/api/printer/get-printer-control-query-options"
import { useSendPrinterCommand } from "@/services/api/printer/use-send-printer-command"

const buttonLabel = { pause: "Pause", resume: "Resume", stop: "Stop" } as const

const buttonIcon = { pause: Pause, resume: Play, stop: Square } as const

type Asking = "stop" | "lightOff" | undefined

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
	const lightOn = pending?.kind === "light" ? pending.lightOn : props.status.chamberLight

	if (state === "offline") return null

	const go = (order: PrinterOrder) => {
		setAsking(undefined)
		send.mutate(order)
	}

	const switchLight = (on: boolean) => {
		if (!on && state === "printing") {
			setAsking("lightOff")
			return
		}

		go({ kind: "light", on })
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
							{pending?.kind === kind ? pendingWords(pending) : buttonLabel[kind]}
						</Button>
					)
				})}
				<div className="ml-auto flex items-center gap-2 text-sm">
					<Lightbulb className="size-4" />
					{pending?.kind === "light" ? pendingWords(pending) : "Light"}
					<Switch.Root
						aria-label="Chamber light"
						checked={lightOn ?? false}
						disabled={disabled}
						onCheckedChange={switchLight}
						className="relative flex h-6 w-10 rounded-full bg-muted p-0.5 transition-colors data-checked:bg-primary data-disabled:opacity-50"
					>
						<Switch.Thumb className="size-5 rounded-full bg-background shadow transition-transform data-checked:translate-x-4" />
					</Switch.Root>
				</div>
			</div>
			{!setUp && <p className="text-sm text-muted-foreground">{notSetUp}</p>}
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
			{asking === "lightOff" && (
				<div role="alertdialog" aria-label="Turn the light off" className="flex flex-col gap-2">
					<p className="text-sm">
						Spaghetti detection needs the light. With it off, the printer cannot spot a failed
						print.
					</p>
					<div className="flex gap-2">
						<Button onClick={() => setAsking(undefined)}>Keep it on</Button>
						<Button variant="outline" onClick={() => go({ kind: "light", on: false })}>
							Turn it off
						</Button>
					</div>
				</div>
			)}
			{failed !== undefined && !busy && (
				<div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-late">
					<p className="font-medium">{failed.reason ?? "The command did not go through"}</p>
					<Button size="sm" variant="outline" onClick={() => go(orderOf(failed))}>
						Retry
					</Button>
				</div>
			)}
			{send.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{send.error.message}
				</p>
			)}
		</section>
	)
}
