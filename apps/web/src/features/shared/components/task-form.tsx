import { useSuspenseQuery } from "@tanstack/react-query"
import { type FormEvent, type KeyboardEvent, type ReactNode, useId, useState } from "react"
import { PlatePicker } from "@/features/shared/components/plate-picker"
import { WhoPicker } from "@/features/shared/components/who-picker"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldError, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import { NativeSelect, NativeSelectOption } from "@/features/shared/ui/native-select"
import { Textarea } from "@/features/shared/ui/textarea"
import { getDesignsQueryOptions } from "@/services/api/design/get-designs-query-options"
import type { TaskValues } from "@/services/api/task/use-create-task"

interface TaskFormProps {
	start: TaskValues
	// Leaves out the choice of design, for a page that is about one design.
	fixedDesign?: boolean
	submitLabel: string
	cancelLabel: string
	busy: boolean
	problem: string | undefined
	onSubmit: (values: TaskValues, onSaved: () => void) => void
	onCancel: () => void
	children?: ReactNode
}

const longestText = 1000

const whoOptions = [
	{ value: "owner", label: "Me" },
	{ value: "agent", label: "Agent" },
] as const

export function TaskForm(props: TaskFormProps) {
	const id = useId()
	const { data: designs } = useSuspenseQuery(getDesignsQueryOptions())
	const [text, setText] = useState(props.start.text)
	const [who, setWho] = useState(props.start.who)
	const [designSlug, setDesignSlug] = useState(props.start.designSlug)
	const [waitingFor, setWaitingFor] = useState(props.start.waitingFor ?? "")
	const [plateIds, setPlateIds] = useState(props.start.neededBeforePlateIds)

	const choices = designs
		.filter((design) => design.status !== "retired" || design.slug === props.start.designSlug)
		.toSorted((left, right) => left.name.localeCompare(right.name))

	const submit = () => {
		if (!text.trim() || props.busy) return

		const values = {
			text: text.trim(),
			who,
			designSlug,
			waitingFor: waitingFor.trim() || undefined,
			neededBeforePlateIds: plateIds,
		}

		props.onSubmit(values, () => {
			setText(props.start.text)
			setWaitingFor(props.start.waitingFor ?? "")
			setPlateIds(props.start.neededBeforePlateIds)
		})
	}

	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		submit()
	}

	const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		// Enter that confirms a Japanese conversion must not save.
		if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return

		event.preventDefault()
		submit()
	}

	return (
		<form onSubmit={handleSubmit} className="flex flex-col gap-3">
			<Field data-invalid={props.problem !== undefined || undefined}>
				<FieldLabel htmlFor={`${id}-text`}>Task</FieldLabel>
				<Textarea
					id={`${id}-text`}
					autoFocus
					autoComplete="off"
					className="min-h-11 rounded-md border-input"
					maxLength={longestText}
					rows={1}
					value={text}
					readOnly={props.busy}
					onChange={(event) => setText(event.target.value)}
					onKeyDown={handleKeyDown}
				/>
			</Field>
			{!props.fixedDesign && (
				<Field>
					<FieldLabel htmlFor={`${id}-design`}>Design</FieldLabel>
					<NativeSelect
						id={`${id}-design`}
						className="w-full"
						value={designSlug ?? ""}
						onChange={(event) => setDesignSlug(event.target.value || undefined)}
					>
						<NativeSelectOption value="">No design</NativeSelectOption>
						{choices.map((design) => (
							<NativeSelectOption key={design.slug} value={design.slug}>
								{design.name}
							</NativeSelectOption>
						))}
					</NativeSelect>
				</Field>
			)}
			<WhoPicker legend="Who does it" options={whoOptions} value={who} onChange={setWho} />
			<Field>
				<FieldLabel htmlFor={`${id}-waiting`}>Waiting for</FieldLabel>
				<Input
					id={`${id}-waiting`}
					autoComplete="off"
					placeholder="Nothing, it can be done now"
					maxLength={longestText}
					value={waitingFor}
					readOnly={props.busy}
					onChange={(event) => setWaitingFor(event.target.value)}
				/>
			</Field>
			<PlatePicker designSlug={designSlug} plateIds={plateIds} onChange={setPlateIds} />
			{props.children}
			<div className="grid grid-cols-2 gap-2">
				<Button variant="outline" disabled={props.busy} onClick={props.onCancel}>
					{props.cancelLabel}
				</Button>
				<Button type="submit" disabled={props.busy || !text.trim()}>
					{props.submitLabel}
				</Button>
			</div>
			{props.problem && <FieldError>{props.problem}</FieldError>}
		</form>
	)
}
