import { useState } from "react"
import { PartForm } from "@/features/shared/components/part-form"
import { TextField } from "@/features/shared/components/text-field"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { type PartKind, useUpdatePart } from "@/services/api/fitted/use-update-part"

interface PartEditorProps {
	part: PartKind
	partKey: string
	name: string
	retired: boolean
	onClose: () => void
}

const partWords: Record<PartKind, string> = { nozzle: "nozzle", bed: "build plate" }

export function PartEditor(props: PartEditorProps) {
	const [name, setName] = useState(props.name)
	const [retiring, setRetiring] = useState(false)
	const update = useUpdatePart()

	const rename = () => {
		update.mutate(
			{ part: props.part, key: props.partKey, change: { kind: "rename", name: name.trim() } },
			{ onSuccess: props.onClose },
		)
	}

	const retire = () => {
		update.mutate(
			{ part: props.part, key: props.partKey, change: { kind: "retire" } },
			{ onSuccess: props.onClose },
		)
	}

	const problem = update.isError ? problemText("The change was not saved", update.error) : undefined

	if (retiring) {
		return (
			<PartForm
				label={`Retire ${props.name}`}
				submitLabel="Retire"
				busy={update.isPending}
				complete
				problem={problem}
				onSubmit={retire}
				onCancel={() => {
					update.reset()
					setRetiring(false)
				}}
			>
				<p className="text-sm">
					Retire {props.name}? It comes off the printer and can no longer be chosen. Its prints keep
					it.
				</p>
			</PartForm>
		)
	}

	return (
		<div className="flex flex-col gap-2">
			<PartForm
				label={`Rename ${props.name}`}
				submitLabel="Save"
				busy={update.isPending}
				complete={Boolean(name.trim()) && name.trim() !== props.name}
				problem={problem}
				onSubmit={rename}
				onCancel={props.onClose}
			>
				<TextField
					label="Name"
					autoFocus
					value={name}
					disabled={update.isPending}
					onChange={setName}
				/>
			</PartForm>
			{!props.retired && (
				<Button
					variant="outline"
					disabled={update.isPending}
					onClick={() => {
						update.reset()
						setRetiring(true)
					}}
				>
					Retire this {partWords[props.part]}
				</Button>
			)}
		</div>
	)
}
