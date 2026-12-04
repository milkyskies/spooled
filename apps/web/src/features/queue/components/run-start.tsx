import { useQuery } from "@tanstack/react-query"
import { Play } from "lucide-react"
import { useId, useState } from "react"
import { isStarting, startQuestion, startWords } from "@/features/queue/run-start-wording"
import { Button } from "@/features/shared/ui/button"
import { canRetry, failureText } from "@/models/failure"
import type { QueueEntry } from "@/models/queue-entry"
import { failureOfError } from "@/services/api/api-failure"
import { getPlateClearanceQueryOptions } from "@/services/api/printer/get-plate-clearance-query-options"
import { getPrintStartQueryOptions } from "@/services/api/printer/get-print-start-query-options"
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
			<div className="grid grid-cols-2 gap-2">
				<Button variant="outline" onClick={props.onClose}>
					Keep it queued
				</Button>
				<Button
					disabled={!cleared || start.isPending}
					onClick={() => start.mutate(props.entry.id, { onSuccess: props.onClose })}
				>
					Start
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
	const failed = latest?.queueEntryId === entry.id && latest.state === "failed"

	return {
		latest,
		words: startWords(latest, entry.id),
		failed,
		busy: isStarting(latest),
		retrySafe: failed && latest.error !== undefined && canRetry(latest.error),
		startable: entry.status === "queued" && entry.plateName !== undefined,
	}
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
				<Button
					variant={start.failed ? "outline" : "default"}
					aria-expanded={asking}
					aria-controls={sheetId}
					onClick={() => setAsking(true)}
				>
					<Play />
					{start.retrySafe ? "Retry" : "Start"}
				</Button>
			)}
			{asking && (
				<div id={sheetId}>
					<StartSheet entry={props.entry} onClose={() => setAsking(false)} />
				</div>
			)}
		</div>
	)
}
