import { gramsText } from "@/features/prints/print-detail-wording"
import { Panel } from "@/features/shared/components/panel"
import { formatGrams } from "@/lib/format"
import { swatchBackground } from "@/lib/swatch-background"
import type { Filament } from "@/models/filament"
import type { PrintJob } from "@/models/print-job"

interface SpoolsPanelProps {
	job: PrintJob
	filaments: ReadonlyArray<Filament>
}

export function SpoolsPanel(props: SpoolsPanelProps) {
	const { spools, grams } = props.job

	return (
		<Panel title="Filament" aside={spools.length > 1 && `${gramsText(grams)} in all`}>
			{spools.length === 0 ? (
				<p className="text-sm text-muted-foreground">{gramsText(grams)}</p>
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
								<span className="font-medium">{formatGrams(spool.grams)}</span>
							</li>
						)
					})}
				</ul>
			)}
		</Panel>
	)
}
