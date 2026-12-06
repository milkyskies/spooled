import { Link } from "@tanstack/react-router"
import { useState } from "react"
import { noFileText, printAgainQuestion } from "@/features/designs/plate-version-wording"
import { ChoiceButton } from "@/features/shared/components/choice-button"
import { jobPurposeLabels } from "@/features/shared/print-wording"
import { Button } from "@/features/shared/ui/button"
import { failureText } from "@/models/failure"
import type { PlateVersion } from "@/models/plate-version"
import type { JobPurpose } from "@/models/print-job"
import { failureOfError } from "@/services/api/api-failure"
import { usePrintAgain } from "@/services/api/queue/use-print-again"

interface PrintAgainProps {
	version: PlateVersion
	lastPurpose: JobPurpose | undefined
}

interface PrintAgainSheetProps {
	version: PlateVersion
	lastPurpose: JobPurpose | undefined
	onClose: () => void
}

const purposes: ReadonlyArray<JobPurpose> = ["stock", "test", "personal", "gift"]

const capitalised = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

function PrintAgainSheet(props: PrintAgainSheetProps) {
	const [purpose, setPurpose] = useState<JobPurpose>(props.lastPurpose ?? "stock")
	const printAgain = usePrintAgain()

	if (printAgain.isSuccess) {
		return (
			<p role="status" className="text-sm">
				v{props.version.number} is in the queue.{" "}
				<Link to="/" className="underline underline-offset-2">
					Start it from Now
				</Link>
			</p>
		)
	}

	return (
		<div
			role="alertdialog"
			aria-label={printAgainQuestion(props.version.number)}
			className="flex flex-col gap-2 rounded-md border p-2"
		>
			<p className="text-sm font-medium">{printAgainQuestion(props.version.number)}</p>
			<fieldset className="grid grid-cols-2">
				<legend className="pb-1 text-sm">Purpose</legend>
				{purposes.map((choice) => (
					<ChoiceButton
						key={choice}
						pressed={purpose === choice}
						onClick={() => setPurpose(choice)}
					>
						{capitalised(jobPurposeLabels[choice])}
					</ChoiceButton>
				))}
			</fieldset>
			<div className="grid grid-cols-2 gap-2">
				<Button variant="outline" onClick={props.onClose}>
					Cancel
				</Button>
				<Button
					disabled={printAgain.isPending}
					onClick={() =>
						printAgain.mutate({
							plateId: props.version.plateId,
							versionId: props.version.id,
							purpose,
						})
					}
				>
					Add to queue
				</Button>
			</div>
			{printAgain.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{failureText(failureOfError(printAgain.error))}
				</p>
			)}
		</div>
	)
}

// Print again only queues the run, pinned to this version. The owner starts it from the queue, where every start check runs.
export function PrintAgain(props: PrintAgainProps) {
	const [open, setOpen] = useState(false)
	const hasFile = props.version.slices.length > 0

	if (open) {
		return (
			<PrintAgainSheet
				version={props.version}
				lastPurpose={props.lastPurpose}
				onClose={() => setOpen(false)}
			/>
		)
	}

	return (
		<div className="flex flex-col items-start gap-1">
			<Button size="sm" variant="outline" disabled={!hasFile} onClick={() => setOpen(true)}>
				Print again
			</Button>
			{!hasFile && (
				<p className="text-xs text-muted-foreground">{noFileText(props.version.number)}</p>
			)}
		</div>
	)
}
