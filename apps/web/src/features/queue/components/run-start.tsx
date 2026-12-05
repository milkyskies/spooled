import { useQuery } from "@tanstack/react-query"
import { Play } from "lucide-react"
import { useId, useState } from "react"
import { isStarting, startQuestion, startWords } from "@/features/queue/run-start-wording"
import {
	isBehind,
	modelChangedText,
	olderVersionQuestion,
} from "@/features/queue/run-version-wording"
import { Button } from "@/features/shared/ui/button"
import { canRetry, failureText } from "@/models/failure"
import type { QueueEntry } from "@/models/queue-entry"
import { failureOfError } from "@/services/api/api-failure"
import { getPlateClearanceQueryOptions } from "@/services/api/printer/get-plate-clearance-query-options"
import { getPrintStartQueryOptions } from "@/services/api/printer/get-print-start-query-options"
import { getPrinterStatusQueryOptions } from "@/services/api/printer/get-printer-status-query-options"
import { useClearPlate } from "@/services/api/printer/use-plate-clearance"
import { useStartPrint } from "@/services/api/printer/use-start-print"

interface RunStartProps {
	entry: QueueEntry
}

interface StartSheetProps {
	entry: QueueEntry
	onClose: () => void
}

// The plate line ticks the plate cleared from here, after the owner has looked, as the tap on the printer card would.
export function StartSheet(props: StartSheetProps) {
	const { data: clearance } = useQuery(getPlateClearanceQueryOptions())
	const clear = useClearPlate()
	const start = useStartPrint()
	const cleared = clearance?.state === "cleared"
	const older =
		props.entry.version && isBehind(props.entry.version) ? props.entry.version : undefined

	return (
		<div
			role="alertdialog"
			aria-label={`Start ${props.entry.title}`}
			className="flex flex-col gap-2"
		>
			<p className="text-sm font-medium">{props.entry.plateName}</p>
			{cleared ? (
				<p className="text-sm">Plate cleared</p>
			) : (
				<div className="flex flex-wrap items-center justify-between gap-2">
					<p className="text-sm text-late">Plate not cleared</p>
					<Button
						size="sm"
						variant="outline"
						disabled={clear.isPending}
						onClick={() => clear.mutate()}
					>
						Plate cleared
					</Button>
				</div>
			)}
			<p className="text-sm">{startQuestion}</p>
			{older && <p className="text-sm font-medium text-caution">{olderVersionQuestion(older)}</p>}
			<div className="grid grid-cols-2 gap-2">
				<Button variant="outline" onClick={props.onClose}>
					Keep it queued
				</Button>
				<Button
					disabled={!cleared || start.isPending}
					onClick={() => start.mutate(props.entry.id, { onSuccess: props.onClose })}
				>
					{older ? `Yes, print v${older.number}` : "Start"}
				</Button>
			</div>
			{start.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{failureText(failureOfError(start.error))}
				</p>
			)}
		</div>
	)
}

export const useRunStart = (entry: QueueEntry) => {
	const { data: latest } = useQuery(getPrintStartQueryOptions())
	const { data: printer } = useQuery(getPrinterStatusQueryOptions())
	const failed = latest?.queueEntryId === entry.id && latest.state === "failed"

	return {
		latest,
		words: startWords(latest, entry.id),
		failed,
		busy: isStarting(latest),
		retrySafe: failed && latest.error !== undefined && canRetry(latest.error),
		startable: entry.status === "queued" && entry.plateName !== undefined,
		// Unknown until the printer status first loads, and the start then refuses with the same words anyway.
		blockedBy: entry.modelChanged ? modelChangedText : printer?.startBlockedBy,
	}
}

interface StartButtonProps {
	start: ReturnType<typeof useRunStart>
	className?: string
	size?: "sm" | "default"
	expanded: boolean
	controls?: string
	// A row has no room beside the button, so the queue says the reason once above its rows.
	reasonOnHover?: boolean
	onClick: () => void
}

// While the printer is busy the button stays in place, disabled, with the reason on hover and beside it.
export function StartButton(props: StartButtonProps) {
	const { start } = props
	const blocked = start.blockedBy !== undefined

	return (
		<span className="flex min-w-0 items-center gap-2" title={start.blockedBy}>
			{blocked && !props.reasonOnHover && (
				<span className="truncate text-xs text-muted-foreground">{start.blockedBy}</span>
			)}
			<Button
				size={props.size}
				className={props.className}
				variant={start.failed ? "outline" : "default"}
				disabled={blocked}
				aria-expanded={props.expanded}
				aria-controls={props.controls}
				aria-description={start.blockedBy}
				onClick={props.onClick}
			>
				<Play />
				{start.retrySafe ? "Retry" : "Start"}
			</Button>
		</span>
	)
}

interface StartStatusProps {
	start: ReturnType<typeof useRunStart>
}

export function StartStatus(props: StartStatusProps) {
	const { words, failed, latest } = props.start
	const failure = failed ? latest : undefined

	if (words === undefined) return null

	return (
		<div role="status" className={failed ? "text-sm text-late" : "text-sm text-live"}>
			<p className="font-medium">{words}</p>
			{failure?.error?.fix !== undefined && <p>{failure.error.fix}</p>}
			{failure && failure.mismatches.length > 0 && (
				<ul className="list-disc pl-5">
					{failure.mismatches.map((mismatch) => (
						<li key={mismatch}>{mismatch}</li>
					))}
				</ul>
			)}
		</div>
	)
}

export function RunStart(props: RunStartProps) {
	const sheetId = useId()
	const [asking, setAsking] = useState(false)
	const start = useRunStart(props.entry)

	if (!start.startable) return null

	return (
		<div className="flex flex-col gap-2 px-3 pt-2">
			<StartStatus start={start} />
			{!start.busy && !asking && (
				<StartButton
					start={start}
					className="flex-1"
					expanded={asking}
					controls={sheetId}
					onClick={() => setAsking(true)}
				/>
			)}
			{asking && start.blockedBy === undefined && (
				<div id={sheetId}>
					<StartSheet entry={props.entry} onClose={() => setAsking(false)} />
				</div>
			)}
		</div>
	)
}
