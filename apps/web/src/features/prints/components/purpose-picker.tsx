import { SaveProblem } from "@/features/prints/components/save-problem"
import { type EditNames, isStale, saveProblem } from "@/features/prints/edit-wording"
import { ChoiceButton } from "@/features/shared/components/choice-button"
import { jobPurposeLabels } from "@/features/shared/print-wording"
import type { JobPurpose, PrintJob } from "@/models/print-job"
import type { CorrectPrint } from "@/services/api/print-job/use-correct-print"

interface PurposePickerProps {
	job: PrintJob
	names: EditNames
	correct: CorrectPrint
}

const purposes: ReadonlyArray<JobPurpose> = ["stock", "test", "personal", "gift"]

const capitalised = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

export function PurposePicker(props: PurposePickerProps) {
	const { job, correct } = props

	const choose = (purpose: JobPurpose) => {
		// A second tap waits for the first answer, because it must send the updatedAt of the first.
		if (correct.isPending || purpose === job.purpose) return

		correct.mutate({ seen: job, correction: { purpose } })
	}

	return (
		<div className="flex max-w-3xl flex-col gap-1">
			<fieldset className="grid grid-cols-2 @sm:grid-cols-4">
				<legend className="pb-1 text-sm font-medium">Purpose</legend>
				{purposes.map((purpose) => (
					<ChoiceButton
						key={purpose}
						pressed={job.purpose === purpose}
						waiting={correct.isPending}
						onClick={() => choose(purpose)}
					>
						{capitalised(jobPurposeLabels[purpose])}
					</ChoiceButton>
				))}
			</fieldset>
			{correct.isError && <SaveProblem problem={saveProblem(correct.error, props.names)} />}
			{isStale(correct.error) && (
				<p className="text-sm">The newer values are shown now. Choose again.</p>
			)}
		</div>
	)
}
