import { useSuspenseQueries, useSuspenseQuery } from "@tanstack/react-query"
import { Option } from "effect"
import { useState } from "react"
import { WrittenBy } from "@/features/assistants/components/written-by"
import { BackToPrints } from "@/features/prints/components/back-to-prints"
import { CorrectPrintForm } from "@/features/prints/components/correct-print"
import { FinishedItemsPanel } from "@/features/prints/components/finished-items-panel"
import { PrintHeading } from "@/features/prints/components/print-heading"
import { PrintHistory } from "@/features/prints/components/print-history"
import { PrintPhotos } from "@/features/prints/components/print-photos"
import { PurposePicker } from "@/features/prints/components/purpose-picker"
import { QuestionCard } from "@/features/prints/components/question-card"
import { SavedNotices } from "@/features/prints/components/saved-notices"
import { SpoolsPanel } from "@/features/prints/components/spools-panel"
import { costRows, momentText, notesOf, sourceText } from "@/features/prints/print-detail-wording"
import { namesFor } from "@/features/prints/spool-names"
import { CostLine } from "@/features/shared/components/cost-line"
import { Panel } from "@/features/shared/components/panel"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { nameOfPart, printMinutesText } from "@/features/shared/print-wording"
import { positionLabels } from "@/features/shared/printer-setup"
import { outsideStartText } from "@/features/shared/slot-lines"
import type { PrintJob } from "@/models/print-job"
import { getBedsQueryOptions } from "@/services/api/bed/get-beds-query-options"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getNozzlesQueryOptions } from "@/services/api/nozzle/get-nozzles-query-options"
import { getPrintJobQueryOptions } from "@/services/api/print-job/get-print-job-query-options"
import { getPrintQuestionQueryOptions } from "@/services/api/print-job/get-print-question-query-options"
import { useCorrectPrint } from "@/services/api/print-job/use-correct-print"
import { getProductsQueryOptions } from "@/services/api/product/get-products-query-options"
import { getSpoolsQueryOptions } from "@/services/api/spool/get-spools-query-options"

interface PrintSheetProps {
	id: string
}

interface PrintDetailsProps {
	job: PrintJob
	hideName?: boolean
}

export function PrintDetails(props: PrintDetailsProps) {
	const job = props.job
	const correct = useCorrectPrint()
	const [editing, setEditing] = useState(false)
	const [designs, filaments, products, nozzles, beds, spools] = useSuspenseQueries({
		queries: [
			getDesignsQueryOptions(),
			getFilamentsQueryOptions(),
			getProductsQueryOptions(),
			getNozzlesQueryOptions(),
			getBedsQueryOptions(),
			getSpoolsQueryOptions(),
		],
	})
	const { data: question } = useSuspenseQuery(getPrintQuestionQueryOptions(job.id))
	const notes = notesOf(job)
	const names = namesFor({
		job,
		spools: spools.data,
		filaments: filaments.data,
		products: products.data,
		nozzles: nozzles.data,
		beds: beds.data,
	})

	// The old answer must not show over the form or after it.
	const edit = () => {
		correct.reset()
		setEditing(true)
	}

	const setup = [
		{ label: positionLabels["left-nozzle"], name: nameOfPart(nozzles.data, job.leftNozzleKey) },
		{ label: positionLabels["right-nozzle"], name: nameOfPart(nozzles.data, job.rightNozzleKey) },
		{ label: positionLabels.bed, name: nameOfPart(beds.data, job.bedKey) },
	]

	const cancel = () => {
		correct.reset()
		setEditing(false)
	}

	return (
		<>
			<PrintHeading
				job={job}
				designs={designs.data}
				editing={editing}
				onEdit={edit}
				hideName={props.hideName === true}
			/>
			<WrittenBy kind="printJob" reference={job.id} />
			{editing ? (
				<PanelBoundary>
					<CorrectPrintForm
						job={job}
						names={names}
						nozzles={nozzles.data}
						beds={beds.data}
						correct={correct}
						onSaved={() => setEditing(false)}
						onCancel={cancel}
					/>
				</PanelBoundary>
			) : (
				<>
					{Option.isSome(question) && question.value.answer === undefined && (
						<QuestionCard job={job} question={question.value} names={names} />
					)}
					<PurposePicker job={job} names={names} correct={correct} />
					<SavedNotices edit={correct.data?.edit} names={names} />
					<div className="max-w-5xl">
						<PanelBoundary>
							<PrintPhotos id={job.id} />
						</PanelBoundary>
					</div>
					<div className="grid max-w-5xl items-start gap-x-8 gap-y-6 @3xl:grid-cols-2">
						<div className="flex min-w-0 flex-col gap-6">
							<Panel title="Time">
								{job.outsideStart && (
									<p className="text-sm font-medium">{outsideStartText(job.outsideStart)}</p>
								)}
								<dl className="tile px-3 py-1">
									<CostLine label="Start" value={momentText(job.startedAt)} />
									<CostLine label="End" value={momentText(job.finishedAt)} />
									<CostLine label="Took" value={printMinutesText(job.minutes)} />
								</dl>
							</Panel>
							<SpoolsPanel job={job} filaments={filaments.data} />
							<FinishedItemsPanel items={job.finishedItems} products={products.data} />
						</div>
						<div className="flex min-w-0 flex-col gap-6">
							<Panel title="Cost">
								<dl className="tile px-3 py-1">
									{costRows(job).map((row) => (
										<CostLine key={row.label} {...row} />
									))}
								</dl>
							</Panel>
							<Panel title="Printer setup">
								<dl className="tile px-3 py-1">
									{setup.map((part) => (
										<CostLine
											key={part.label}
											label={part.label}
											value={part.name ?? "Not known"}
										/>
									))}
								</dl>
							</Panel>
							<Panel title="Notes" aside={sourceText(job.source)}>
								{notes.length === 0 && <p className="text-sm text-muted-foreground">None</p>}
								{notes.map((note) => (
									<p key={note} className="text-sm whitespace-pre-wrap wrap-anywhere">
										{note}
									</p>
								))}
							</Panel>
						</div>
					</div>
				</>
			)}
			<Panel title="Changes" className="mt-2 max-w-5xl">
				<PanelBoundary>
					<PrintHistory id={job.id} names={names} />
				</PanelBoundary>
			</Panel>
		</>
	)
}

export function PrintSheet(props: PrintSheetProps) {
	const { data: found } = useSuspenseQuery(getPrintJobQueryOptions(props.id))

	return (
		<div className="@container flex flex-col gap-4">
			<BackToPrints />
			{Option.match(found, {
				onNone: () => <p className="text-sm">No such print</p>,
				onSome: (job) => <PrintDetails job={job} />,
			})}
		</div>
	)
}
