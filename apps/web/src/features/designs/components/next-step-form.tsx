import { type FormEvent, type KeyboardEvent, useState } from "react"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldError, FieldLabel } from "@/features/shared/ui/field"
import { Textarea } from "@/features/shared/ui/textarea"
import type { Design } from "@/models/design"
import { useUpdateDesign } from "@/services/api/design/use-update-design"

interface NextStepFormProps {
	design: Design
}

const longestNextStep = 200

export function NextStepForm(props: NextStepFormProps) {
	const saved = props.design.nextStep ?? ""
	const [draft, setDraft] = useState<string>()
	const update = useUpdateDesign({ optimistic: true, onSuccess: () => setDraft(undefined) })

	const text = draft ?? saved
	const changed = update.isPending || text.trim() !== saved

	const save = () => {
		if (!changed || update.isPending) return

		update.mutate({ slug: props.design.slug, change: { nextStep: text.trim() || undefined } })
	}

	const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
		event.preventDefault()
		save()
	}

	const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		// Enter that confirms a Japanese conversion must not save.
		if (event.key !== "Enter" || event.nativeEvent.isComposing) return

		event.preventDefault()
		save()
	}

	return (
		<form onSubmit={handleSubmit}>
			<Field data-invalid={update.isError || undefined}>
				<FieldLabel htmlFor="next-step">Next step</FieldLabel>
				<Textarea
					id="next-step"
					name="next-step"
					autoComplete="off"
					className="min-h-11 rounded-md border-input"
					maxLength={longestNextStep}
					placeholder="Nothing planned"
					rows={1}
					value={text}
					readOnly={update.isPending}
					onChange={(event) => setDraft(event.target.value)}
					onKeyDown={handleKeyDown}
				/>
				{changed && (
					<div className="grid grid-cols-2 gap-2">
						<Button
							variant="outline"
							disabled={update.isPending}
							onClick={() => setDraft(undefined)}
						>
							Undo
						</Button>
						<Button type="submit" disabled={update.isPending}>
							Save
						</Button>
					</div>
				)}
				{update.isError && <FieldError>The next step was not saved. Try again.</FieldError>}
			</Field>
		</form>
	)
}
