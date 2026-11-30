import { type FormEvent, type ReactNode, useId, useState } from "react"
import { kindLabels } from "@/features/listings/listing-wording"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldError, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import type { ListingImageKind } from "@/models/listing"

export interface ImageValues {
	readonly job: string
	readonly kind: ListingImageKind
	readonly note: string | null
}

interface ImageFormProps {
	start: ImageValues
	submitLabel: string
	busy: boolean
	problem: string | undefined
	onSubmit: (values: ImageValues) => void
	onCancel: () => void
	children?: ReactNode
}

const kinds: ReadonlyArray<ListingImageKind> = ["render", "photo", "drawing", "card"]

export function ImageForm(props: ImageFormProps) {
	const id = useId()
	const [job, setJob] = useState(props.start.job)
	const [kind, setKind] = useState(props.start.kind)
	const [note, setNote] = useState(props.start.note ?? "")

	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()

		if (!job.trim() || props.busy) return

		props.onSubmit({ job: job.trim(), kind, note: note.trim() || null })
	}

	return (
		<form onSubmit={handleSubmit} className="flex flex-col gap-3">
			<Field>
				<FieldLabel htmlFor={`${id}-job`}>What the image is for</FieldLabel>
				<Input
					id={`${id}-job`}
					autoFocus
					autoComplete="off"
					maxLength={200}
					placeholder="Hero, Size drawing"
					value={job}
					onChange={(event) => setJob(event.target.value)}
				/>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-kind`}>Kind</FieldLabel>
				<NativeSelect
					id={`${id}-kind`}
					className="w-full"
					value={kind}
					onChange={(event) => setKind(kinds.find((entry) => entry === event.target.value) ?? kind)}
				>
					{kinds.map((entry) => (
						<NativeSelectOption key={entry} value={entry}>
							{kindLabels[entry]}
						</NativeSelectOption>
					))}
				</NativeSelect>
			</Field>
			<Field>
				<FieldLabel htmlFor={`${id}-note`}>Note</FieldLabel>
				<Input
					id={`${id}-note`}
					autoComplete="off"
					maxLength={1000}
					placeholder="Needs the print"
					value={note}
					onChange={(event) => setNote(event.target.value)}
				/>
			</Field>
			{props.children}
			<div className="grid grid-cols-2 gap-2">
				<Button variant="outline" disabled={props.busy} onClick={props.onCancel}>
					Cancel
				</Button>
				<Button type="submit" disabled={props.busy || !job.trim()}>
					{props.submitLabel}
				</Button>
			</div>
			{props.problem && <FieldError>{props.problem}</FieldError>}
		</form>
	)
}
