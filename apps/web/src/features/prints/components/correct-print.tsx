import { useMutation, useQueryClient, useSuspenseQueries } from "@tanstack/react-query"
import { Option } from "effect"
import { RefreshCw } from "lucide-react"
import { type FormEvent, useId, useState } from "react"
import { NewerValue } from "@/features/prints/components/newer-value"
import { SaveProblem } from "@/features/prints/components/save-problem"
import { SpoolRows } from "@/features/prints/components/spool-rows"
import { type EditNames, isStale, saveProblem } from "@/features/prints/edit-wording"
import { momentText } from "@/features/prints/print-detail-wording"
import {
	correctionOf,
	type DraftField,
	draftOf,
	isValid,
	newerFields,
	type PrintDraft,
	problemsOf,
	rebase,
} from "@/features/prints/print-draft"
import { ChoiceButton } from "@/features/shared/components/choice-button"
import { Panel } from "@/features/shared/components/panel"
import { nameOfPart, outcomeLabels } from "@/features/shared/print-wording"
import { fitsSide, positionLabels } from "@/features/shared/printer-setup"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { Checkbox } from "@/features/shared/ui/checkbox"
import { Field, FieldError, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import { Textarea } from "@/features/shared/ui/textarea"
import { formatGrams } from "@/lib/format"
import type { Bed } from "@/models/bed"
import type { Nozzle } from "@/models/nozzle"
import type { PrintJob, PrintOutcome } from "@/models/print-job"
import { getPrintJobQueryOptions } from "@/services/api/print-job/get-print-job-query-options"
import { getSpoolChargesQueryOptions } from "@/services/api/print-job/get-spool-charges-query-options"
import type { CorrectPrint } from "@/services/api/print-job/use-correct-print"
import { getPrinterSlotsQueryOptions } from "@/services/api/printer-slot/get-printer-slots-query-options"
import { getSpoolsQueryOptions } from "@/services/api/spool/get-spools-query-options"

interface CorrectPrintFormProps {
	job: PrintJob
	names: EditNames
	nozzles: ReadonlyArray<Nozzle>
	beds: ReadonlyArray<Bed>
	correct: CorrectPrint
	onSaved: () => void
	onCancel: () => void
}

interface PartSelectProps {
	label: string
	parts: ReadonlyArray<{ readonly key: string; readonly name: string; readonly retired: boolean }>
	value: string
	newer: string | undefined
	onChange: (key: string) => void
}

const outcomes: ReadonlyArray<PrintOutcome> = ["success", "failed", "cancelled"]

const textareaClass = "min-h-11 rounded-md border-input"

function PartSelect(props: PartSelectProps) {
	const id = useId()
	const choices = props.parts.filter((part) => !part.retired || part.key === props.value)

	return (
		<Field>
			<FieldLabel htmlFor={id}>{props.label}</FieldLabel>
			<NativeSelect
				id={id}
				className="w-full"
				value={props.value}
				onChange={(event) => props.onChange(event.target.value)}
			>
				<NativeSelectOption value="">Not known</NativeSelectOption>
				{choices.map((part) => (
					<NativeSelectOption key={part.key} value={part.key}>
						{part.name}
					</NativeSelectOption>
				))}
			</NativeSelect>
			<NewerValue value={props.newer} />
		</Field>
	)
}

const spoolsText = (job: PrintJob, names: EditNames) =>
	job.spools.length === 0
		? "No spool"
		: job.spools
				.map((spool) => `${names.spool(spool.spoolId)} ${formatGrams(spool.grams)}`)
				.join(", ")

export function CorrectPrintForm(props: CorrectPrintFormProps) {
	const { job, names, correct } = props
	const id = useId()
	const queryClient = useQueryClient()
	const [spools, slots, charges] = useSuspenseQueries({
		queries: [
			getSpoolsQueryOptions(),
			getPrinterSlotsQueryOptions(),
			getSpoolChargesQueryOptions(job.id),
		],
	})
	const [opened] = useState(job)
	// The version that the form starts from, which the save sends. A refetch must not move it, because the owner would overwrite values they never saw.
	const [seen, setSeen] = useState(job)
	const [draft, setDraft] = useState(() => draftOf(job))
	const [changeSpoolWeights, setChangeSpoolWeights] = useState(true)
	const [tried, setTried] = useState(false)

	const reload = useMutation({
		mutationFn: () => queryClient.fetchQuery({ ...getPrintJobQueryOptions(job.id), staleTime: 0 }),
		onSuccess: (found) => {
			const latest = Option.getOrElse(found, () => seen)

			setDraft((typed) => rebase(typed, seen, latest))
			setSeen(latest)
			correct.reset()
		},
	})

	const busy = correct.isPending || reload.isPending
	// A save that succeeds changes the print itself just before the form closes.
	const stale = !correct.isPending && (job.updatedAt !== seen.updatedAt || isStale(correct.error))
	const problems = problemsOf(draft)
	const newer = newerFields(opened, job, draft)

	const set = <Key extends DraftField>(field: Key, value: PrintDraft[Key]) =>
		setDraft((typed) => ({ ...typed, [field]: value }))

	const newerText = (field: DraftField, text: string) => (newer.has(field) ? text : undefined)

	const save = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		setTried(true)

		if (busy || stale || !isValid(problems)) return

		const correction = correctionOf(seen, draft, changeSpoolWeights)

		if (correction === undefined) return props.onCancel()

		correct.mutate({ seen, correction }, { onSuccess: props.onSaved })
	}

	const shownProblems = tried
		? problems
		: { spools: new Map<string, string>(), startedAt: undefined, minutes: undefined }

	return (
		<form onSubmit={save} aria-label="Correct this print" className="flex max-w-5xl flex-col gap-6">
			<div className="grid items-start gap-x-8 gap-y-6 @3xl:grid-cols-2">
				<div className="flex min-w-0 flex-col gap-6">
					<Panel title="Result">
						<fieldset className="grid grid-cols-3">
							<legend className="sr-only">Result</legend>
							{outcomes.map((outcome) => (
								<ChoiceButton
									key={outcome}
									pressed={draft.outcome === outcome}
									onClick={() => set("outcome", outcome)}
								>
									{outcomeLabels[outcome]}
								</ChoiceButton>
							))}
						</fieldset>
						<NewerValue value={newerText("outcome", outcomeLabels[job.outcome])} />
						{(draft.outcome !== "success" || draft.failureReason !== "" || seen.failureReason) && (
							<Field>
								<FieldLabel htmlFor={`${id}-reason`}>Reason</FieldLabel>
								<Textarea
									id={`${id}-reason`}
									className={textareaClass}
									rows={1}
									value={draft.failureReason}
									onChange={(event) => set("failureReason", event.target.value)}
								/>
								<NewerValue value={newerText("failureReason", job.failureReason ?? "None")} />
							</Field>
						)}
						{seen.needsDetails && (
							<div>
								{/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI renders the checkbox input inside this label. */}
								<label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
									<Checkbox
										checked={draft.detailsComplete}
										onCheckedChange={(checked) => set("detailsComplete", checked)}
									/>
									The details are complete
								</label>
							</div>
						)}
					</Panel>
					<Panel title="Filament">
						<SpoolRows
							seen={seen}
							rows={draft.spools}
							problems={problems.spools}
							showProblems={tried}
							names={names}
							spools={spools.data}
							slots={slots.data}
							charges={charges.data}
							changeSpoolWeights={changeSpoolWeights}
							onRows={(rows) => set("spools", rows)}
							onChangeSpoolWeights={setChangeSpoolWeights}
						/>
						<NewerValue value={newerText("spools", spoolsText(job, names))} />
					</Panel>
				</div>
				<div className="flex min-w-0 flex-col gap-6">
					<Panel title="Time" aside="Japan time">
						<Field data-invalid={shownProblems.startedAt !== undefined || undefined}>
							<FieldLabel htmlFor={`${id}-start`}>Start</FieldLabel>
							<Input
								id={`${id}-start`}
								type="datetime-local"
								value={draft.startedAt}
								onChange={(event) => set("startedAt", event.target.value)}
							/>
							{shownProblems.startedAt && <FieldError>{shownProblems.startedAt}</FieldError>}
							<NewerValue value={newerText("startedAt", momentText(job.startedAt))} />
						</Field>
						<Field>
							<FieldLabel htmlFor={`${id}-end`}>End</FieldLabel>
							<Input
								id={`${id}-end`}
								type="datetime-local"
								value={draft.finishedAt}
								onChange={(event) => set("finishedAt", event.target.value)}
							/>
							<NewerValue value={newerText("finishedAt", momentText(job.finishedAt))} />
						</Field>
						<Field data-invalid={shownProblems.minutes !== undefined || undefined}>
							<FieldLabel htmlFor={`${id}-minutes`}>Took, in minutes</FieldLabel>
							<Input
								id={`${id}-minutes`}
								inputMode="numeric"
								autoComplete="off"
								value={draft.minutes}
								onChange={(event) => set("minutes", event.target.value)}
							/>
							{shownProblems.minutes && <FieldError>{shownProblems.minutes}</FieldError>}
							<NewerValue value={newerText("minutes", String(job.minutes ?? "Not known"))} />
						</Field>
					</Panel>
					<Panel title="Printer setup">
						<PartSelect
							label={positionLabels["left-nozzle"]}
							parts={props.nozzles.filter(
								(nozzle) => fitsSide(nozzle, "left-nozzle") || nozzle.key === draft.leftNozzleKey,
							)}
							value={draft.leftNozzleKey}
							newer={newerText(
								"leftNozzleKey",
								nameOfPart(props.nozzles, job.leftNozzleKey) ?? "Not known",
							)}
							onChange={(key) => set("leftNozzleKey", key)}
						/>
						<PartSelect
							label={positionLabels["right-nozzle"]}
							parts={props.nozzles.filter(
								(nozzle) => fitsSide(nozzle, "right-nozzle") || nozzle.key === draft.rightNozzleKey,
							)}
							value={draft.rightNozzleKey}
							newer={newerText(
								"rightNozzleKey",
								nameOfPart(props.nozzles, job.rightNozzleKey) ?? "Not known",
							)}
							onChange={(key) => set("rightNozzleKey", key)}
						/>
						<PartSelect
							label={positionLabels.bed}
							parts={props.beds}
							value={draft.bedKey}
							newer={newerText("bedKey", nameOfPart(props.beds, job.bedKey) ?? "Not known")}
							onChange={(key) => set("bedKey", key)}
						/>
					</Panel>
					<Panel title="Notes">
						<Textarea
							aria-label="Notes"
							className={textareaClass}
							rows={2}
							value={draft.notes}
							onChange={(event) => set("notes", event.target.value)}
						/>
						<NewerValue value={newerText("notes", job.notes ?? "None")} />
					</Panel>
				</div>
			</div>
			<div className="flex max-w-lg flex-col gap-3">
				{stale && (
					<div role="alert" className="flex flex-col items-start gap-2 tile p-3 text-sm">
						<p className="font-medium text-late">This print changed since you opened it.</p>
						<p>Reload to take the newer values. What you typed stays.</p>
						<Button variant="outline" disabled={busy} onClick={() => reload.mutate()}>
							<RefreshCw aria-hidden />
							Reload
						</Button>
						{reload.isError && (
							<p className="font-medium text-late">{problemText("Not loaded", reload.error)}</p>
						)}
					</div>
				)}
				<div className="grid grid-cols-2 gap-2">
					<Button variant="outline" disabled={busy} onClick={props.onCancel}>
						Cancel
					</Button>
					<Button type="submit" disabled={busy || stale}>
						{correct.isPending ? "Saving" : "Save"}
					</Button>
				</div>
				{tried && !isValid(problems) && (
					<p role="alert" className="text-sm font-medium text-late">
						Not saved. The fields marked in red are not right yet.
					</p>
				)}
				{correct.isError && !stale && <SaveProblem problem={saveProblem(correct.error, names)} />}
			</div>
		</form>
	)
}
