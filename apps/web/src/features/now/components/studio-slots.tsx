import { useQuery } from "@tanstack/react-query"
import { useState } from "react"
import { Sheet } from "@/features/shared/components/sheet"
import { StudioButton } from "@/features/shared/components/studio-button"
import { notConnected, pendingWords, slotTitle } from "@/features/shared/studio-wording"
import { Button } from "@/features/shared/ui/button"
import { useStudio } from "@/features/shared/use-studio"
import { type StudioSlot, studioSlots } from "@/models/studio-job"
import { getStudioFilamentsQueryOptions } from "@/services/api/studio/get-studio-filaments-query-options"

export function StudioSlots() {
	const studio = useStudio()
	const [picking, setPicking] = useState<StudioSlot | undefined>(undefined)

	if (studio.connection?.kind === "not-connected")
		return (
			<section aria-label="Set filament" className="text-sm text-muted-foreground">
				{notConnected}
			</section>
		)

	const choose = (slot: StudioSlot, preset: string) => {
		setPicking(undefined)
		studio.run({ kind: "slot-set", slot, filament: { kind: "preset", preset } })
	}

	return (
		<section aria-label="Set filament" className="flex flex-col gap-3">
			<ul className="flex flex-col gap-3">
				{studioSlots.map((slot) => {
					const target = { kind: "slot-set", slot } as const

					return (
						<li key={slot}>
							<StudioButton
								label={`Set filament · ${slotTitle(slot)}`}
								pendingLabel={pendingWords(target)}
								state={studio.stateOf(target)}
								onPress={() => setPicking(slot)}
								onRetry={studio.retryOf(target)}
							/>
						</li>
					)
				})}
			</ul>
			{picking !== undefined && (
				<PresetPicker
					slot={picking}
					onPick={(preset) => choose(picking, preset)}
					onCancel={() => setPicking(undefined)}
				/>
			)}
		</section>
	)
}

interface PresetPickerProps {
	slot: StudioSlot
	onPick: (preset: string) => void
	onCancel: () => void
}

function PresetPicker(props: PresetPickerProps) {
	const { data: presets, isError } = useQuery(getStudioFilamentsQueryOptions())

	return (
		<Sheet label={`Filament for ${slotTitle(props.slot)}`}>
			<h3 className="type-heading">Filament for {slotTitle(props.slot)}</h3>
			{isError && (
				<p role="alert" className="text-sm text-late">
					spooled could not list its studio filaments
				</p>
			)}
			{presets?.length === 0 && (
				<p className="text-sm text-muted-foreground">spooled lists no studio filaments yet.</p>
			)}
			<ul className="flex flex-col gap-2">
				{presets?.map((preset) => (
					<li key={preset}>
						<Button
							variant="outline"
							className="h-auto min-h-14 w-full justify-start py-3 text-left text-base whitespace-normal"
							onClick={() => props.onPick(preset)}
						>
							{preset}
						</Button>
					</li>
				))}
			</ul>
			<Button className="h-14 w-full text-base" onClick={props.onCancel}>
				Cancel
			</Button>
		</Sheet>
	)
}
