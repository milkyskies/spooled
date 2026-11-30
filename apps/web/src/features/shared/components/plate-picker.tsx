import { useSuspenseQueries } from "@tanstack/react-query"
import { ChevronDown } from "lucide-react"
import { useId, useState } from "react"
import { PanelBoundary } from "@/features/shared/components/panel-boundary"
import { plateChoices, togglePlate } from "@/features/shared/needed-before"
import { Button } from "@/features/shared/ui/button"
import { Checkbox } from "@/features/shared/ui/checkbox"
import { cn } from "@/lib/utils"
import type { Plate } from "@/models/plate"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import { getPlatesQueryOptions } from "@/services/api/plate/get-plates-query-options"

interface PlatePickerProps {
	designSlug: string | undefined
	plateIds: ReadonlyArray<string>
	onChange: (plateIds: ReadonlyArray<string>) => void
}

interface PlateRowsProps {
	legend: string
	plates: ReadonlyArray<Plate>
	chosen: ReadonlySet<string>
	onToggle: (id: string) => void
}

function PlateRows(props: PlateRowsProps) {
	return (
		<fieldset className="min-w-0">
			<legend className="text-xs text-muted-foreground wrap-anywhere">{props.legend}</legend>
			<ul className="border-y">
				{props.plates.map((plate) => (
					<li key={plate.id} className="border-b last:border-b-0">
						{/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI renders the checkbox input inside this label. */}
						<label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
							<Checkbox
								checked={props.chosen.has(plate.id)}
								onCheckedChange={() => props.onToggle(plate.id)}
							/>
							<span className="min-w-0 wrap-anywhere">{plate.name}</span>
						</label>
					</li>
				))}
			</ul>
		</fieldset>
	)
}

function PlateChoices(props: PlatePickerProps) {
	const [plates, designs] = useSuspenseQueries({
		queries: [getPlatesQueryOptions(), getDesignsQueryOptions()],
	})
	const chosen = new Set(props.plateIds)
	const { own, others } = plateChoices(plates.data, designs.data, props.designSlug, chosen)
	// A chosen plate must be in sight when the choice opens.
	const [othersOpen, setOthersOpen] = useState(
		own.length === 0 || others.some((group) => group.plates.some((plate) => chosen.has(plate.id))),
	)
	const ownName = designs.data.find((design) => design.slug === props.designSlug)?.name

	const toggle = (id: string) => props.onChange(togglePlate(props.plateIds, id))

	if (own.length === 0 && others.length === 0) {
		return <p className="text-sm text-muted-foreground">No design has a plate yet.</p>
	}

	return (
		<div className="flex flex-col gap-3">
			{own.length > 0 && (
				<PlateRows
					legend={ownName ?? "This design"}
					plates={own}
					chosen={chosen}
					onToggle={toggle}
				/>
			)}
			{own.length > 0 && others.length > 0 && (
				<Button
					variant="ghost"
					className="-ml-2 w-fit px-2"
					aria-expanded={othersOpen}
					onClick={() => setOthersOpen(!othersOpen)}
				>
					<ChevronDown aria-hidden className={cn(othersOpen && "rotate-180")} />
					Plates of other designs
				</Button>
			)}
			{(othersOpen || own.length === 0) &&
				others.map((group) => (
					<PlateRows
						key={group.designSlug}
						legend={group.designName}
						plates={group.plates}
						chosen={chosen}
						onToggle={toggle}
					/>
				))}
		</div>
	)
}

export function PlatePicker(props: PlatePickerProps) {
	const choicesId = useId()
	const [open, setOpen] = useState(false)
	const count = props.plateIds.length

	return (
		<div className="flex min-w-0 flex-col gap-2">
			<Button
				variant="ghost"
				className="-ml-2 w-fit px-2"
				aria-expanded={open}
				aria-controls={open ? choicesId : undefined}
				onClick={() => setOpen(!open)}
			>
				<ChevronDown aria-hidden className={cn(open && "rotate-180")} />
				{count === 0
					? "Needed before a plate"
					: `Needed before ${count} ${count === 1 ? "plate" : "plates"}`}
			</Button>
			{open && (
				<div id={choicesId}>
					<PanelBoundary>
						<PlateChoices {...props} />
					</PanelBoundary>
				</div>
			)}
		</div>
	)
}
