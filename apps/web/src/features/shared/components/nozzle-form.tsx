import { useState } from "react"
import { type Choice, ChoiceField } from "@/features/shared/components/choice-field"
import { PartForm } from "@/features/shared/components/part-form"
import { TextField } from "@/features/shared/components/text-field"
import { fitsLabels, fitsSide } from "@/features/shared/printer-setup"
import { problemText } from "@/features/shared/problem-text"
import type { NozzlePosition } from "@/models/fitted"
import type { NozzleFits, NozzleFlow } from "@/models/nozzle"
import { type NozzleValues, useCreateNozzle } from "@/services/api/nozzle/use-create-nozzle"

interface NozzleFormProps {
	// Where the new nozzle is about to be fitted. Only the sides that go there are offered.
	position?: NozzlePosition | undefined
	onCreated?: ((key: string) => void) | undefined
	onClose: () => void
}

type Diameter = NozzleValues["diameterMm"]

// Written as records so that a value the API gains cannot be left out.
const diameters: { [Value in Diameter]: Choice<Value> } = {
	0.2: { value: 0.2, label: "0.2 mm" },
	0.4: { value: 0.4, label: "0.4 mm" },
	0.6: { value: 0.6, label: "0.6 mm" },
	0.8: { value: 0.8, label: "0.8 mm" },
}

const flows: { [Value in NozzleFlow]: Choice<Value> } = {
	standard: { value: "standard", label: "Standard flow" },
	high_flow: { value: "high_flow", label: "High flow" },
	e3d_high_flow: { value: "e3d_high_flow", label: "E3D high flow" },
}

const sides: { [Value in NozzleFits]: Choice<Value> } = {
	left: { value: "left", label: fitsLabels.left },
	right: { value: "right", label: fitsLabels.right },
	either: { value: "either", label: fitsLabels.either },
}

const diameterChoices = Object.values(diameters).toSorted((one, other) => one.value - other.value)

const sideOf: Record<NozzlePosition, NozzleFits> = {
	"left-nozzle": "left",
	"right-nozzle": "right",
}

export function NozzleForm(props: NozzleFormProps) {
	const create = useCreateNozzle(props.onCreated)
	const [name, setName] = useState("")
	const [diameterMm, setDiameterMm] = useState<Diameter>()
	const [flow, setFlow] = useState<NozzleFlow>()
	const [material, setMaterial] = useState("")
	const [fits, setFits] = useState(props.position && sideOf[props.position])

	const position = props.position
	const sideChoices = Object.values(sides).filter(
		(side) => !position || fitsSide({ fits: side.value }, position),
	)
	const complete = Boolean(name.trim() && diameterMm && flow && material.trim() && fits)

	const submit = () => {
		if (!diameterMm || !flow || !fits) return

		create.mutate(
			{ name: name.trim(), diameterMm, flow, material: material.trim(), fits },
			{ onSuccess: props.onClose },
		)
	}

	return (
		<PartForm
			label="Add a nozzle"
			submitLabel="Add"
			busy={create.isPending}
			complete={complete}
			problem={create.isError ? problemText("The nozzle was not added", create.error) : undefined}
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
				label="Size"
				choices={diameterChoices}
				value={diameterMm}
				disabled={create.isPending}
				onChange={setDiameterMm}
			/>
			<ChoiceField
				label="Flow"
				choices={Object.values(flows)}
				value={flow}
				disabled={create.isPending}
				onChange={setFlow}
			/>
			<TextField
				label="Material"
				value={material}
				disabled={create.isPending}
				onChange={setMaterial}
			/>
			<ChoiceField
				label="Side"
				choices={sideChoices}
				value={fits}
				disabled={create.isPending}
				onChange={setFits}
			/>
		</PartForm>
	)
}
