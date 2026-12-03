import { useState } from "react"
import { type Choice, ChoiceField } from "@/features/shared/components/choice-field"
import { PartForm } from "@/features/shared/components/part-form"
import { TextField } from "@/features/shared/components/text-field"
import { isRefusedOnX2d } from "@/features/shared/printer-setup"
import { problemText } from "@/features/shared/problem-text"
import type { BedType } from "@/models/bed"
import { useCreateBed } from "@/services/api/bed/use-create-bed"

interface BedFormProps {
	onCreated?: ((key: string) => void) | undefined
	onClose: () => void
}

const choice = <Value extends BedType>(value: Value): Choice<Value> => ({
	value,
	label: isRefusedOnX2d(value) ? `${value} (not for the X2D)` : value,
})

// Written as a record so that a type the API gains cannot be left out.
const bedTypes: { [Value in BedType]: Choice<Value> } = {
	"Textured PEI Plate": choice("Textured PEI Plate"),
	"High Temp Plate": choice("High Temp Plate"),
	"Engineering Plate": choice("Engineering Plate"),
	"Supertack Plate": choice("Supertack Plate"),
	"Cool Plate": choice("Cool Plate"),
	"3D Effect Plate": choice("3D Effect Plate"),
}

export function BedForm(props: BedFormProps) {
	const create = useCreateBed(props.onCreated)
	const [name, setName] = useState("")
	const [bedType, setBedType] = useState<BedType>()

	const submit = () => {
		if (!bedType) return

		create.mutate({ name: name.trim(), bedType }, { onSuccess: props.onClose })
	}

	return (
		<PartForm
			label="Add a build plate"
			submitLabel="Add"
			busy={create.isPending}
			complete={Boolean(name.trim() && bedType)}
			problem={
				create.isError ? problemText("The build plate was not added", create.error) : undefined
			}
			onSubmit={submit}
			onCancel={props.onClose}
		>
			<TextField
				label="Name"
				autoFocus
				value={name}
				disabled={create.isPending}
				onChange={setName}
			/>
			<ChoiceField
				label="Type"
				choices={Object.values(bedTypes)}
				value={bedType}
				disabled={create.isPending}
				hint="The Bambu Studio type it is sliced as. A custom plate takes one of these and keeps its own name."
				onChange={setBedType}
			/>
		</PartForm>
	)
}
