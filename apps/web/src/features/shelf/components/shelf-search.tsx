import { Checkbox } from "@/features/shared/ui/checkbox"
import { Input } from "@/features/shared/ui/input"

interface ShelfSearchProps {
	text: string
	includeEmpty: boolean
	onTextChange: (text: string) => void
	onIncludeEmptyChange: (includeEmpty: boolean) => void
}

export function ShelfSearch(props: ShelfSearchProps) {
	return (
		<div className="flex flex-col gap-1">
			<Input
				type="search"
				aria-label="Search the spools"
				placeholder="Search: white, elegoo petg, slot 2"
				autoComplete="off"
				value={props.text}
				onChange={(event) => props.onTextChange(event.target.value)}
			/>
			{/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI renders the checkbox input inside this label. */}
			<label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
				<Checkbox checked={props.includeEmpty} onCheckedChange={props.onIncludeEmptyChange} />
				Include empty spools
			</label>
		</div>
	)
}
