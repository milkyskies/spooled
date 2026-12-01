import { useId } from "react"
import { Field, FieldLabel } from "@/features/shared/ui/field"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"

export interface Choice<Value extends string | number> {
	readonly value: Value
	readonly label: string
}

interface ChoiceFieldProps<Value extends string | number> {
	label: string
	choices: ReadonlyArray<Choice<Value>>
	value: Value | undefined
	disabled: boolean
	hint?: string
	onChange: (value: Value | undefined) => void
}

export function ChoiceField<Value extends string | number>(props: ChoiceFieldProps<Value>) {
	const id = useId()

	return (
		<Field>
			<FieldLabel htmlFor={id}>{props.label}</FieldLabel>
			<NativeSelect
				id={id}
				className="w-full"
				aria-describedby={props.hint && `${id}-hint`}
				disabled={props.disabled}
				value={props.value ?? ""}
				onChange={(event) =>
					props.onChange(
						props.choices.find((choice) => String(choice.value) === event.target.value)?.value,
					)
				}
			>
				<NativeSelectOption value="">Choose</NativeSelectOption>
				{props.choices.map((choice) => (
					<NativeSelectOption key={choice.value} value={choice.value}>
						{choice.label}
					</NativeSelectOption>
				))}
			</NativeSelect>
			{props.hint && (
				<p id={`${id}-hint`} className="text-sm text-muted-foreground">
					{props.hint}
				</p>
			)}
		</Field>
	)
}
