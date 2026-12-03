import { type FormEvent, useId, useState } from "react"
import { firstQuietHours, quietHoursProblem } from "@/features/alerts/alert-wording"
import { Panel } from "@/features/shared/components/panel"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { Checkbox } from "@/features/shared/ui/checkbox"
import { Field, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import type { QuietHours } from "@/models/alert"
import { useUpdateAlertSettings } from "@/services/api/alert/use-update-alert-settings"

interface QuietHoursPanelProps {
	quietHours: QuietHours | undefined
}

interface HoursFormProps {
	saved: QuietHours
	waiting: boolean
	onSave: (hours: QuietHours) => void
}

const ends = [
	["start", "From"],
	["end", "To"],
] as const

function HoursForm(props: HoursFormProps) {
	const id = useId()
	const [draft, setDraft] = useState(props.saved)
	const problem = quietHoursProblem(draft)
	const unchanged = draft.start === props.saved.start && draft.end === props.saved.end

	const save = (event: FormEvent) => {
		event.preventDefault()

		if (problem || unchanged) return

		props.onSave(draft)
	}

	return (
		<form className="flex flex-col gap-2" onSubmit={save}>
			<div className="grid grid-cols-2 gap-3">
				{ends.map(([end, label]) => (
					<Field key={end}>
						<FieldLabel htmlFor={`${id}-${end}`}>{label}</FieldLabel>
						<Input
							id={`${id}-${end}`}
							type="time"
							value={draft[end]}
							onChange={(event) => setDraft({ ...draft, [end]: event.target.value })}
						/>
					</Field>
				))}
			</div>
			{problem && <p className="text-sm font-medium text-late">{problem}</p>}
			{!unchanged && (
				<Button type="submit" className="self-start" disabled={!!problem || props.waiting}>
					Save hours
				</Button>
			)}
		</form>
	)
}

export function QuietHoursPanel(props: QuietHoursPanelProps) {
	const update = useUpdateAlertSettings({ optimistic: true })

	return (
		<Panel title="Quiet hours" aside="Japan time">
			{/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI renders the checkbox input inside this label. */}
			<label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
				<Checkbox
					checked={props.quietHours !== undefined}
					disabled={update.isPending}
					onCheckedChange={(checked) =>
						update.mutate({ quietHours: checked ? firstQuietHours : null })
					}
				/>
				Hold alerts during quiet hours
			</label>
			{props.quietHours && (
				<HoursForm
					key={`${props.quietHours.start}-${props.quietHours.end}`}
					saved={props.quietHours}
					waiting={update.isPending}
					onSave={(quietHours) => update.mutate({ quietHours })}
				/>
			)}
			<p className="text-xs text-muted-foreground">
				Nothing breaks through. Held alerts arrive as one summary when quiet hours end.
			</p>
			{update.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("Quiet hours did not change", update.error)}
				</p>
			)}
		</Panel>
	)
}
