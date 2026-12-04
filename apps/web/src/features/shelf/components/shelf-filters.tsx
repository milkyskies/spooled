import { Checkbox } from "@/features/shared/ui/checkbox"
import { Input } from "@/features/shared/ui/input"
import { type MaterialGroup, materialName } from "@/features/shelf/shelf-groups"
import { cn } from "@/lib/utils"

interface ShelfFiltersProps {
	text: string
	material: string | undefined
	inSlot: boolean
	includeEmpty: boolean
	groups: ReadonlyArray<MaterialGroup>
	onTextChange: (text: string) => void
	onMaterialChange: (material: string | undefined) => void
	onInSlotChange: (inSlot: boolean) => void
	onIncludeEmptyChange: (includeEmpty: boolean) => void
}

const gramsText = (grams: number) => `${Math.round(grams).toLocaleString("en")} g`

const spoolCount = (count: number) => `${count} ${count === 1 ? "spool" : "spools"}`

interface MaterialChipProps {
	label: string
	detail: string
	pressed: boolean
	onPress: () => void
}

function MaterialChip(props: MaterialChipProps) {
	return (
		<button
			type="button"
			aria-pressed={props.pressed}
			className={cn(
				"flex min-h-9 shrink-0 items-baseline gap-1.5 rounded-md border border-input px-3 text-sm hover:border-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
				props.pressed && "border-primary bg-primary text-primary-foreground hover:border-primary",
			)}
			onClick={props.onPress}
		>
			<span className="font-medium">{props.label}</span>
			<span className={cn("text-xs", props.pressed ? "opacity-80" : "text-muted-foreground")}>
				{props.detail}
			</span>
		</button>
	)
}

export function ShelfFilters(props: ShelfFiltersProps) {
	const count = props.groups.reduce((total, group) => total + group.spools.length, 0)
	const grams = props.groups.reduce((total, group) => total + group.grams, 0)

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center gap-x-5 gap-y-1">
				<Input
					type="search"
					aria-label="Search the spools"
					placeholder="Search: white, elegoo petg, slot 2"
					autoComplete="off"
					className="min-w-0 flex-1 basis-60"
					value={props.text}
					onChange={(event) => props.onTextChange(event.target.value)}
				/>
				{/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI renders the checkbox input inside this label. */}
				<label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
					<Checkbox checked={props.inSlot} onCheckedChange={props.onInSlotChange} />
					In a slot
				</label>
				{/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI renders the checkbox input inside this label. */}
				<label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
					<Checkbox checked={props.includeEmpty} onCheckedChange={props.onIncludeEmptyChange} />
					Include empty spools
				</label>
			</div>
			<fieldset className="-mx-4 flex min-w-0 gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
				<legend className="sr-only">Material</legend>
				<MaterialChip
					label="All"
					detail={`${spoolCount(count)} · ${gramsText(grams)}`}
					pressed={props.material === undefined}
					onPress={() => props.onMaterialChange(undefined)}
				/>
				{props.groups.map((group) => (
					<MaterialChip
						key={group.material}
						label={materialName(group.material)}
						detail={`${group.spools.length} · ${gramsText(group.grams)}`}
						pressed={props.material === group.material}
						onPress={() =>
							props.onMaterialChange(props.material === group.material ? undefined : group.material)
						}
					/>
				))}
			</fieldset>
		</div>
	)
}
