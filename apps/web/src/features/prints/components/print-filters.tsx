import { CircleHelp } from "lucide-react"
import type { DesignChoice } from "@/features/prints/print-list"
import {
	changeFilter,
	noDesign,
	type PrintsSearch,
	parsePrintsSearch,
} from "@/features/prints/prints-search"
import { ChoiceButton } from "@/features/shared/components/choice-button"
import { outcomeLabels } from "@/features/shared/print-wording"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import type { PrintOutcome } from "@/models/print-job"

interface PrintFiltersProps {
	search: PrintsSearch
	designs: ReadonlyArray<DesignChoice>
	needingDetails: number
	onChange: (search: PrintsSearch) => void
}

const outcomes: ReadonlyArray<PrintOutcome> = ["success", "failed", "cancelled"]

export function PrintFilters(props: PrintFiltersProps) {
	const { search, onChange } = props

	return (
		<fieldset className="grid max-w-3xl grid-cols-2 gap-2 *:min-w-0 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
			<legend className="sr-only">Filters</legend>
			<NativeSelect
				aria-label="Result"
				className="w-full"
				value={search.result ?? ""}
				onChange={(event) =>
					onChange(
						changeFilter(search, {
							result: parsePrintsSearch({ result: event.target.value }).result,
						}),
					)
				}
			>
				<NativeSelectOption value="">Any result</NativeSelectOption>
				{outcomes.map((outcome) => (
					<NativeSelectOption key={outcome} value={outcome}>
						{outcomeLabels[outcome]}
					</NativeSelectOption>
				))}
			</NativeSelect>
			<NativeSelect
				aria-label="Design"
				className="w-full"
				value={search.design ?? ""}
				onChange={(event) =>
					onChange(changeFilter(search, { design: event.target.value || undefined }))
				}
			>
				<NativeSelectOption value="">Any design</NativeSelectOption>
				<NativeSelectOption value={noDesign}>No design</NativeSelectOption>
				{props.designs.map((design) => (
					<NativeSelectOption key={design.slug} value={design.slug}>
						{design.name}
					</NativeSelectOption>
				))}
			</NativeSelect>
			<ChoiceButton
				pressed={search.needsDetails === true}
				className="col-span-2 border border-input sm:col-span-1 px-3 text-foreground"
				onClick={() =>
					onChange(changeFilter(search, { needsDetails: search.needsDetails ? undefined : true }))
				}
			>
				<CircleHelp aria-hidden />
				Needs details
				<span className="ml-1">{props.needingDetails}</span>
			</ChoiceButton>
		</fieldset>
	)
}
