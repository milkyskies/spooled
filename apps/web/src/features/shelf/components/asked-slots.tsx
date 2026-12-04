import { Panel } from "@/features/shared/components/panel"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { swatchBackground } from "@/lib/swatch-background"
import type { ColourNames } from "@/models/colour-names"
import type { Filament } from "@/models/filament"
import { type PrinterSlot, slotDisplayName } from "@/models/printer-slot"
import type { Spool } from "@/models/spool"
import { useLoadSpool } from "@/services/api/printer-slot/use-load-spool"

interface AskedSlotsProps {
	slots: ReadonlyArray<PrinterSlot>
	spoolsById: ReadonlyMap<string, Spool>
	filamentsByKey: ReadonlyMap<string, Filament>
	colourNames: ColourNames
}

export function AskedSlots(props: AskedSlotsProps) {
	const loadSpool = useLoadSpool()

	return (
		<Panel title="Which spool is loaded?" aside="The printer could not tell these apart">
			<ul className="flex flex-col gap-4">
				{props.slots.map((slot) => (
					<li key={slot.slot} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
						<div className="flex items-center gap-3 sm:w-56">
							<div
								className="size-11 shrink-0 rounded-sm border border-foreground/20"
								style={{ background: slot.reportedColourHex ?? "var(--muted)" }}
							/>
							<div>
								<p className="text-sm font-medium">{slotDisplayName(slot.slot)}</p>
								<p className="text-xs text-muted-foreground">
									reports {slot.reportedMaterial ?? "unknown"}
									{props.colourNames.slots.has(slot.slot) &&
										`, ${props.colourNames.slots.get(slot.slot)}`}
								</p>
							</div>
						</div>
						<div className="flex flex-wrap gap-2">
							{slot.candidateSpoolIds.map((spoolId) => {
								const spool = props.spoolsById.get(spoolId)
								const filament = spool ? props.filamentsByKey.get(spool.filamentKey) : undefined
								const pending = loadSpool.isPending && loadSpool.variables?.spoolId === spoolId

								return (
									<Button
										key={spoolId}
										variant="outline"
										disabled={loadSpool.isPending}
										onClick={() => loadSpool.mutate({ slot: slot.slot, spoolId })}
									>
										<span
											className="size-3 rounded-full border border-foreground/30"
											style={{
												background: swatchBackground(
													filament?.colourHex,
													filament?.speckleColourHex,
												),
											}}
										/>
										{filament?.name ?? "Unknown spool"}
										<span className="text-muted-foreground">
											{spool
												? `${spool.status}, ${Math.round(spool.remainingGrams)} g`
												: spoolId.slice(-6)}
										</span>
										{pending && "…"}
									</Button>
								)
							})}
						</div>
					</li>
				))}
			</ul>
			{loadSpool.isError && (
				<p className="text-sm text-late">
					{problemText("The spool was not loaded", loadSpool.error)}
				</p>
			)}
		</Panel>
	)
}
