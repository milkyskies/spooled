import { useId, useRef, useState } from "react"
import { PrintAnywayMark } from "@/features/shared/components/print-anyway-mark"
import { ReadinessMark } from "@/features/shared/components/readiness-mark"
import { SlotWarning } from "@/features/shared/components/slot-warning"
import { printAnywayQuestion } from "@/features/shared/readiness"
import { Button } from "@/features/shared/ui/button"
import { type QueueEntry, RunChange } from "@/models/queue-entry"
import type { Readiness } from "@/models/readiness"

interface PrintAnywayProps {
	readiness: Readiness
	onConfirm: () => void
}

interface RunReadinessProps {
	entry: QueueEntry
	onChange: (change: RunChange) => void
	defaultOpen?: boolean
}

function PrintAnyway(props: PrintAnywayProps) {
	const questionId = useId()
	const [asking, setAsking] = useState(false)

	return (
		<div className="flex flex-col gap-2">
			<Button
				variant="outline"
				aria-expanded={asking}
				aria-controls={asking ? questionId : undefined}
				onClick={() => setAsking(!asking)}
			>
				Print anyway
			</Button>
			{asking && (
				<div role="alert" id={questionId} className="flex flex-col gap-2">
					<p className="text-sm wrap-anywhere">{printAnywayQuestion(props.readiness)}</p>
					<Button onClick={props.onConfirm}>Yes, print anyway</Button>
				</div>
			)}
		</div>
	)
}

export function RunReadiness(props: RunReadinessProps) {
	const { entry } = props
	const mark = useRef<HTMLButtonElement>(null)

	const setPrintAnyway = (printAnyway: boolean) => {
		props.onChange(new RunChange({ printAnyway }))
		// The button just tapped goes away, so the keyboard continues from the mark.
		mark.current?.focus()
	}

	if (!entry.readiness) return null

	return (
		<div className="px-3">
			<SlotWarning lines={entry.slotLines} className="mb-2" />
			<ReadinessMark
				readiness={entry.readiness}
				name={entry.title}
				buttonRef={mark}
				defaultOpen={props.defaultOpen}
			>
				{entry.status === "queued" && !entry.printAnyway && (
					<PrintAnyway readiness={entry.readiness} onConfirm={() => setPrintAnyway(true)} />
				)}
			</ReadinessMark>
			<div role="status">
				{entry.printAnyway && (
					<PrintAnywayMark>
						{entry.status === "queued" && (
							<Button
								variant="ghost"
								className="px-3"
								aria-label={`Undo print anyway for ${entry.title}`}
								onClick={() => setPrintAnyway(false)}
							>
								Undo
							</Button>
						)}
					</PrintAnywayMark>
				)}
			</div>
		</div>
	)
}
