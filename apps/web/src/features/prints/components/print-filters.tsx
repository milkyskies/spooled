import { CircleHelp } from "lucide-react"
import type { DesignChoice } from "@/features/prints/print-list"
import {
	changeFilter,
	noDesign,
	type PrintsSearch,
	parsePrintsSearch,
} from "@/features/prints/prints-search"
import { ChoiceButton } from "@/features/shared/components/choice-button"
import { jobPurposeLabels, outcomeLabels } from "@/features/shared/print-wording"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import type { JobPurpose, PrintOutcome } from "@/models/print-job"

interface PrintFiltersProps {
	search: PrintsSearch
	designs: ReadonlyArray<DesignChoice>
	needingDetails: number
	shown: number
	found: number
	onChange: (search: PrintsSearch) => void
}

const outcomes: ReadonlyArray<PrintOutcome> = ["success", "failed", "cancelled"]

const purposes: ReadonlyArray<JobPurpose> = ["stock", "test", "personal", "gift"]

const purposeOptionLabels: Record<JobPurpose, string> = {
	stock: `Made ${jobPurposeLabels.stock}`,
	test: "Made as a test",
	personal: `Made ${jobPurposeLabels.personal}`,
	gift: "Made as a gift",
}

export function PrintFilters(props: PrintFiltersProps) {
	const { search, onChange } = props

	return (
		<fieldset className="grid grid-cols-2 items-center gap-2 *:min-w-0 lg:flex lg:flex-wrap">
			<legend className="sr-only">Filters</legend>
			<NativeSelect
				aria-label="Result"
				className="w-full lg:w-40"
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
				aria-label="Purpose"
				className="w-full lg:w-40"
				value={search.purpose ?? ""}
				onChange={(event) =>
					onChange(
						changeFilter(search, {
							purpose: parsePrintsSearch({ purpose: event.target.value }).purpose,
						}),
					)
				}
			>
				<NativeSelectOption value="">Any purpose</NativeSelectOption>
				{purposes.map((purpose) => (
					<NativeSelectOption key={purpose} value={purpose}>
						{purposeOptionLabels[purpose]}
					</NativeSelectOption>
				))}
			</NativeSelect>
			<NativeSelect
				aria-label="Design"
				className="w-full lg:w-56"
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
				className="border border-input px-3 text-foreground"
				onClick={() =>
					onChange(changeFilter(search, { needsDetails: search.needsDetails ? undefined : true }))
				}
			>
				<CircleHelp aria-hidden />
				Needs details
				<span className="ml-1">{props.needingDetails}</span>
			</ChoiceButton>
			<p className="col-span-2 text-sm text-muted-foreground lg:ml-auto">
				{props.shown === props.found
					? `${props.found} ${props.found === 1 ? "print" : "prints"}`
					: `${props.shown} of ${props.found} prints`}
			</p>
		</fieldset>
	)
}
