import { useId } from "react"
import { Field, FieldDescription, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"

interface TextFieldProps {
	label: string
	value: string
	disabled: boolean
	autoFocus?: boolean
	hint?: string
	onChange: (value: string) => void
}

// The longest name the API takes.
const longestName = 200

export function TextField(props: TextFieldProps) {
	const id = useId()

	return (
		<Field>
			<FieldLabel htmlFor={id}>{props.label}</FieldLabel>
			<Input
				id={id}
				autoFocus={props.autoFocus}
				autoComplete="off"
				maxLength={longestName}
				value={props.value}
				readOnly={props.disabled}
				onChange={(event) => props.onChange(event.target.value)}
			/>
			{props.hint && <FieldDescription>{props.hint}</FieldDescription>}
		</Field>
	)
}
