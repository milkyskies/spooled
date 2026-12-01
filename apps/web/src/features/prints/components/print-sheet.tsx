import { useSuspenseQueries, useSuspenseQuery } from "@tanstack/react-query"
import { Option } from "effect"
import { BackToPrints } from "@/features/prints/components/back-to-prints"
import { FinishedItemsPanel } from "@/features/prints/components/finished-items-panel"
import { PrintHeading } from "@/features/prints/components/print-heading"
import { SpoolsPanel } from "@/features/prints/components/spools-panel"
import { costRows, momentText, notesOf, sourceText } from "@/features/prints/print-detail-wording"
import { CostLine } from "@/features/shared/components/cost-line"
import { Panel } from "@/features/shared/components/panel"
import { nameOfPart, printMinutesText } from "@/features/shared/print-wording"
import { positionLabels } from "@/features/shared/printer-setup"
import type { PrintJob } from "@/models/print-job"
import { getBedsQueryOptions } from "@/services/api/bed/get-beds-query-options"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import { getFilamentsQueryOptions } from "@/services/api/filament/get-filaments-query-options"
import { getNozzlesQueryOptions } from "@/services/api/nozzle/get-nozzles-query-options"
import { getPrintJobQueryOptions } from "@/services/api/print-job/get-print-job-query-options"
import { getProductsQueryOptions } from "@/services/api/product/get-products-query-options"

interface PrintSheetProps {
	id: string
}

interface PrintDetailsProps {
	job: PrintJob
}

function PrintDetails(props: PrintDetailsProps) {
	const job = props.job
	const [designs, filaments, products, nozzles, beds] = useSuspenseQueries({
		queries: [
			getDesignsQueryOptions(),
			getFilamentsQueryOptions(),
			getProductsQueryOptions(),
			getNozzlesQueryOptions(),
			getBedsQueryOptions(),
		],
	})
	const notes = notesOf(job)

	const setup = [
		{ label: positionLabels["left-nozzle"], name: nameOfPart(nozzles.data, job.leftNozzleKey) },
		{ label: positionLabels["right-nozzle"], name: nameOfPart(nozzles.data, job.rightNozzleKey) },
		{ label: positionLabels.bed, name: nameOfPart(beds.data, job.bedKey) },
	]

	return (
		<>
			<PrintHeading job={job} designs={designs.data} />
			<div className="grid max-w-5xl items-start gap-x-8 gap-y-6 md:grid-cols-2">
				<div className="flex min-w-0 flex-col gap-6">
					<Panel title="Time">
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
								<CostLine key={part.label} label={part.label} value={part.name ?? "Not known"} />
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
	)
}

export function PrintSheet(props: PrintSheetProps) {
	const { data: found } = useSuspenseQuery(getPrintJobQueryOptions(props.id))

	return (
		<div className="flex flex-col gap-4">
			<BackToPrints />
			{Option.match(found, {
				onNone: () => <p className="text-sm">No such print</p>,
				onSome: (job) => <PrintDetails job={job} />,
			})}
		</div>
	)
}
