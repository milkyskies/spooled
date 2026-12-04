import { Popover } from "@base-ui/react/popover"
import type { CSSProperties, ReactNode } from "react"
import type { PrintedRun } from "@/features/day/day-layout"
import { lateText, pinText } from "@/features/queue/run-plan-wording"
import { PlatePicture } from "@/features/shared/components/plate-picture"
import { checkLabels, markOf, unmetChecks, unmetLabels } from "@/features/shared/readiness"
import { formatClock, formatDay, formatMinutes } from "@/lib/format"
import type { OutsidePrint } from "@/models/queue-day"
import type { QueueEntry } from "@/models/queue-entry"

interface StripCardProps {
	card: ReactNode
	label: string
	className: string
	style: CSSProperties
	children?: ReactNode
	triggerProps?: Record<string, unknown>
}

// A mouse sees the card on hover, and a finger with a tap.
export function StripCard(props: StripCardProps) {
	return (
		<Popover.Root>
			<Popover.Trigger
				openOnHover
				delay={150}
				closeDelay={100}
				nativeButton={false}
				aria-label={props.label}
				render={<div {...props.triggerProps} className={props.className} style={props.style} />}
			>
				{props.children}
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner side="bottom" align="start" sideOffset={6} className="z-50">
					<Popover.Popup className="flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-md border bg-background p-3 text-sm text-foreground shadow-md outline-none">
						{props.card}
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	)
}

interface CardLineProps {
	label: string
	value: string
	late?: boolean
}

function CardLine(props: CardLineProps) {
	return (
		<div className="flex items-baseline justify-between gap-3">
			<dt className="text-xs text-muted-foreground">{props.label}</dt>
			<dd className={props.late ? "text-right font-medium text-late" : "text-right"}>
				{props.value}
			</dd>
		</div>
	)
}

interface CardHeadProps {
	plateId: string | undefined
	title: string
	designSlug: string | undefined
}

function CardHead(props: CardHeadProps) {
	return (
		<div className="flex items-center gap-3">
			<PlatePicture plateId={props.plateId} name={props.title} size="rail" />
			<div className="min-w-0">
				<p className="truncate font-medium">{props.title}</p>
				<p className="truncate text-xs text-muted-foreground">
					{props.designSlug ?? "outside fab"}
				</p>
			</div>
		</div>
	)
}

const readinessLine = (entry: QueueEntry) => {
	if (entry.readiness === undefined) return undefined

	const unmet = unmetChecks(entry.readiness)

	if (markOf(entry.readiness) === "ready" || unmet.length === 0) return "Ready"

	const reasons = unmet.map(
		(check) => `${checkLabels[check.kind]}: ${unmetLabels[check.state].toLowerCase()}`,
	)

	return `${entry.printAnyway ? "Print anyway" : "Not ready"}. ${reasons.join(", ")}`
}

interface RunCardProps {
	entry: QueueEntry
	now: Date
}

export function RunCard(props: RunCardProps) {
	const { entry, now } = props
	const printing = entry.status === "printing"
	const readiness = printing ? undefined : readinessLine(entry)

	return (
		<>
			<CardHead plateId={entry.plateId} title={entry.title} designSlug={entry.designSlug} />
			<dl className="flex flex-col gap-1">
				<CardLine
					label={printing ? "Started" : "Starts"}
					value={formatClock(entry.estimatedStartAt, now)}
				/>
				<CardLine
					label={printing ? "Ends" : "Finishes"}
					value={formatClock(entry.estimatedFinishAt, now)}
					late={entry.late}
				/>
				<CardLine
					label="Takes"
					value={entry.minutes === undefined ? "unknown" : formatMinutes(entry.minutes)}
				/>
				<CardLine
					label="For"
					value={
						entry.orderNumber
							? `order ${entry.orderNumber}`
							: entry.orderId
								? "order"
								: entry.purpose
					}
				/>
				<CardLine
					label="Due"
					value={entry.dueOn ? formatDay(entry.dueOn) : "—"}
					late={entry.late}
				/>
			</dl>
			{printing && <p className="font-medium text-live">Printing now</p>}
			{entry.late && <p className="font-medium text-late">{lateText(entry)}</p>}
			{entry.pin && <p>{pinText(entry.pin, now)}</p>}
			{readiness && <p className="text-muted-foreground">{readiness}</p>}
		</>
	)
}

const outcomeLines: Record<PrintedRun["outcome"], string> = {
	success: "Printed",
	failed: "Failed",
	cancelled: "Cancelled",
}

interface PrintedCardProps {
	run: PrintedRun
	now: Date
}

export function PrintedCard(props: PrintedCardProps) {
	const { run, now } = props
	const minutes = Math.round((run.finishedAt.getTime() - run.startedAt.getTime()) / 60_000)

	return (
		<>
			<CardHead plateId={run.plateId} title={run.title} designSlug={run.designSlug} />
			<dl className="flex flex-col gap-1">
				<CardLine label="Started" value={formatClock(run.startedAt, now)} />
				<CardLine label="Ended" value={formatClock(run.finishedAt, now)} />
				<CardLine label="Took" value={formatMinutes(minutes)} />
			</dl>
			<p className={run.outcome === "success" ? "font-medium" : "font-medium text-late"}>
				{outcomeLines[run.outcome]}
			</p>
		</>
	)
}

interface OutsideCardProps {
	print: OutsidePrint
	now: Date
}

// A print started in Studio or on the printer has no queued run, so the card says only what the printer reported.
export function OutsideCard(props: OutsideCardProps) {
	const { print, now } = props
	const minutes = Math.round((print.endsAt.getTime() - print.startedAt.getTime()) / 60_000)

	return (
		<>
			<CardHead
				plateId={undefined}
				title={print.plate ?? "Print on the printer"}
				designSlug={undefined}
			/>
			<dl className="flex flex-col gap-1">
				<CardLine label="Started" value={formatClock(print.startedAt, now)} />
				<CardLine label="Ends" value={print.paused ? "paused" : formatClock(print.endsAt, now)} />
				<CardLine label="Takes" value={formatMinutes(minutes)} />
				<CardLine label="For" value="not from the queue" />
			</dl>
			<p className="font-medium text-live">{print.paused ? "Paused" : "Printing now"}</p>
		</>
	)
}
