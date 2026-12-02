import { Panel } from "@/features/shared/components/panel"
import { estimateReason, gramsText, printGramsText } from "@/features/shared/print-wording"
import { swatchBackground } from "@/lib/swatch-background"
import type { Filament } from "@/models/filament"
import type { PrintJob } from "@/models/print-job"

interface SpoolsPanelProps {
	job: PrintJob
	filaments: ReadonlyArray<Filament>
}

export function SpoolsPanel(props: SpoolsPanelProps) {
	const { job } = props
	const { spools, gramsEstimate } = job

	return (
		<Panel title="Filament" aside={spools.length > 1 && `${printGramsText(job)} in all`}>
			{spools.length === 0 ? (
				<p className="text-sm text-muted-foreground">{gramsText(job.grams)}</p>
			) : (
				<ul className="divide-y tile px-3 py-1">
					{spools.map((spool) => {
						const filament = props.filaments.find((entry) => entry.key === spool.filamentKey)

						return (
							<li
								key={spool.spoolId}
								className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-3 py-2 text-sm"
							>
								<span
									aria-hidden
									className="h-6 rounded-sm border border-foreground/20"
									style={{
										background: swatchBackground(filament?.colourHex, filament?.speckleColourHex),
									}}
								/>
								<span className="wrap-anywhere">{filament?.name ?? spool.filamentKey}</span>
								<span className="font-medium">{printGramsText(job, spool.grams)}</span>
							</li>
						)
					})}
				</ul>
			)}
			{spools.length > 0 && gramsEstimate !== undefined && (
				<p className="text-sm text-muted-foreground">{estimateReason(gramsEstimate)}</p>
			)}
		</Panel>
	)
}
