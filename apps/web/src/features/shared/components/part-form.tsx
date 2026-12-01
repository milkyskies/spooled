import type { ReactNode } from "react"
import { Button } from "@/features/shared/ui/button"
import { FieldError } from "@/features/shared/ui/field"

interface PartFormProps {
	label: string
	submitLabel: string
	busy: boolean
	// False while a field is still to be filled in.
	complete: boolean
	problem: string | undefined
	onSubmit: () => void
	onCancel: () => void
	children: ReactNode
}

export function PartForm(props: PartFormProps) {
	return (
		<form
			aria-label={props.label}
			className="flex w-full flex-col gap-3"
			onSubmit={(event) => {
				event.preventDefault()

				if (props.complete && !props.busy) props.onSubmit()
			}}
		>
			{props.children}
			<div className="grid grid-cols-2 gap-2">
				<Button variant="outline" disabled={props.busy} onClick={props.onCancel}>
					Cancel
				</Button>
				<Button type="submit" disabled={props.busy || !props.complete}>
					{props.busy ? "Saving" : props.submitLabel}
				</Button>
			</div>
			{props.problem && <FieldError>{props.problem}</FieldError>}
		</form>
	)
}
