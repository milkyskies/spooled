import { AddButton } from "@/features/shared/components/add-button"
import { BedForm } from "@/features/shared/components/bed-form"
import { NozzleForm } from "@/features/shared/components/nozzle-form"
import type { FittedPosition } from "@/models/fitted"

interface AddPartProps {
	// Where the new part is about to be fitted, or the kind of part when it is only listed.
	for: FittedPosition | "nozzle"
	className?: string
	onCreated?: (key: string) => void
}

export function AddPart(props: AddPartProps) {
	const target = props.for

	if (target === "bed") {
		return (
			<AddButton label="Add a build plate" className={props.className}>
				{(close) => <BedForm onCreated={props.onCreated} onClose={close} />}
			</AddButton>
		)
	}

	return (
		<AddButton label="Add a nozzle" className={props.className}>
			{(close) => (
				<NozzleForm
					position={target === "nozzle" ? undefined : target}
					onCreated={props.onCreated}
					onClose={close}
				/>
			)}
		</AddButton>
	)
}
