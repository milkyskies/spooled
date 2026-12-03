import { type KeyboardEvent, useId, useRef, useState } from "react"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { FieldError } from "@/features/shared/ui/field"
import { Textarea } from "@/features/shared/ui/textarea"
import { cn } from "@/lib/utils"
import type { ListingSize } from "@/models/listing"

interface TextEditorProps {
	label: string
	start: string
	oneLine?: boolean | undefined
	hint?: string | undefined
	// The sizes the text may hold. Absent for a text whose braces mean nothing.
	sizes?: ReadonlyArray<ListingSize> | undefined
	describe: (text: string) => { readonly text: string; readonly isPast: boolean }
	busy: boolean
	error: Error | null
	onSave: (text: string) => void
	onCancel: () => void
}

export function TextEditor(props: TextEditorProps) {
	const id = useId()
	const input = useRef<HTMLTextAreaElement>(null)
	const [text, setText] = useState(props.start)
	const count = props.describe(text)

	const save = () => {
		if (!props.busy) props.onSave(text)
	}

	const change = (next: string) => setText(props.oneLine ? next.replace(/[\r\n]+/gu, " ") : next)

	const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		// Enter that confirms a Japanese conversion must not save.
		if (!props.oneLine || event.key !== "Enter" || event.nativeEvent.isComposing) return

		event.preventDefault()
		save()
	}

	const insert = (key: string) => {
		const field = input.current
		const start = field?.selectionStart ?? text.length
		const end = field?.selectionEnd ?? text.length

		change(`${text.slice(0, start)}{${key}}${text.slice(end)}`)
		field?.focus()
	}

	return (
		<form
			className="flex flex-col gap-2"
			onSubmit={(event) => {
				event.preventDefault()
				save()
			}}
		>
			<Textarea
				ref={input}
				id={id}
				autoFocus
				lang="ja"
				autoComplete="off"
				aria-label={props.label}
				aria-describedby={`${id}-count`}
				className={cn(
					"min-h-11 rounded-md [line-break:strict] wrap-anywhere",
					!props.oneLine && "min-h-40",
				)}
				rows={1}
				value={text}
				readOnly={props.busy}
				onChange={(event) => change(event.target.value)}
				onKeyDown={handleKeyDown}
			/>
			<p
				id={`${id}-count`}
				className={cn("text-sm", count.isPast ? "font-medium text-late" : "text-muted-foreground")}
			>
				{count.text}
			</p>
			{props.hint && <p className="text-sm text-muted-foreground">{props.hint}</p>}
			{props.sizes && props.sizes.length > 0 && (
				<div className="flex flex-col gap-1">
					<p className="text-sm text-muted-foreground">Put in a size of the design</p>
					<ul className="flex flex-wrap gap-2">
						{props.sizes.map((size) => (
							<li key={size.key} className="max-w-full">
								<Button
									variant="outline"
									className="h-auto min-h-11 max-w-full whitespace-normal wrap-anywhere"
									disabled={props.busy}
									onClick={() => insert(size.key)}
								>
									{size.key} {size.value} {size.unit}
								</Button>
							</li>
						))}
					</ul>
				</div>
			)}
			<div className="grid grid-cols-2 gap-2">
				<Button variant="outline" disabled={props.busy} onClick={props.onCancel}>
					Cancel
				</Button>
				<Button type="submit" disabled={props.busy}>
					{props.busy ? "Saving" : "Save"}
				</Button>
			</div>
			{props.error && <FieldError>{problemText("The text was not saved", props.error)}</FieldError>}
		</form>
	)
}
