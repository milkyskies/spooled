import { ChoiceButton } from "@/features/shared/components/choice-button"

interface WhoPickerProps<Value extends string> {
	legend: string
	options: ReadonlyArray<{ readonly value: Value; readonly label: string }>
	value: Value
	onChange: (value: Value) => void
}

export function WhoPicker<Value extends string>(props: WhoPickerProps<Value>) {
	return (
		<fieldset className="flex">
			<legend className="sr-only">{props.legend}</legend>
			{props.options.map((option) => {
				const pressed = option.value === props.value

				return (
					<ChoiceButton
						key={option.value}
						pressed={pressed}
						className="min-w-16 flex-1 px-3"
						onClick={() => props.onChange(option.value)}
					>
						{option.label}
					</ChoiceButton>
				)
			})}
		</fieldset>
	)
}
