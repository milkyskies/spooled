import { useSuspenseQuery } from "@tanstack/react-query"
import { type FormEvent, useId, useState } from "react"
import { Panel } from "@/features/shared/components/panel"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import type { Settings } from "@/models/settings"
import { getSettingsQueryOptions } from "@/services/api/settings/get-settings-query-options"
import { useUpdateSettings } from "@/services/api/settings/use-update-settings"

interface HoursDraft {
	readonly hoursStart: string
	readonly hoursEnd: string
	readonly plateGapMinutes: string
}

const draftOf = (settings: Settings): HoursDraft => ({
	hoursStart: settings.hoursStart,
	hoursEnd: settings.hoursEnd,
	plateGapMinutes: String(settings.plateGapMinutes),
})

const gapProblem = (gap: string) => {
	const minutes = Number(gap)

	if (gap.trim() === "" || !Number.isInteger(minutes) || minutes < 0 || minutes > 240) {
		return "The gap is a whole number of minutes from 0 to 240."
	}

	return undefined
}

interface HoursFormProps {
	saved: Settings
}

function HoursForm(props: HoursFormProps) {
	const id = useId()
	const update = useUpdateSettings({ optimistic: true })
	const [draft, setDraft] = useState(() => draftOf(props.saved))
	const saved = draftOf(props.saved)
	const problem = gapProblem(draft.plateGapMinutes)
	const unchanged =
		draft.hoursStart === saved.hoursStart &&
		draft.hoursEnd === saved.hoursEnd &&
		draft.plateGapMinutes === saved.plateGapMinutes

	const save = (event: FormEvent) => {
		event.preventDefault()

		if (problem || unchanged) return

		update.mutate({
			hoursStart: draft.hoursStart,
			hoursEnd: draft.hoursEnd,
			plateGapMinutes: Number(draft.plateGapMinutes),
		})
	}

	return (
		<form className="flex flex-col gap-3" onSubmit={save}>
			<div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
				<Field>
					<FieldLabel htmlFor={`${id}-start`}>From</FieldLabel>
					<Input
						id={`${id}-start`}
						type="time"
						value={draft.hoursStart}
						onChange={(event) => setDraft({ ...draft, hoursStart: event.target.value })}
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={`${id}-end`}>To</FieldLabel>
					<Input
						id={`${id}-end`}
						type="time"
						value={draft.hoursEnd}
						onChange={(event) => setDraft({ ...draft, hoursEnd: event.target.value })}
					/>
				</Field>
				<Field className="col-span-2 sm:col-span-1">
					<FieldLabel htmlFor={`${id}-gap`}>Clearing the plate, minutes</FieldLabel>
					<Input
						id={`${id}-gap`}
						type="number"
						inputMode="numeric"
						min={0}
						max={240}
						value={draft.plateGapMinutes}
						onChange={(event) => setDraft({ ...draft, plateGapMinutes: event.target.value })}
					/>
				</Field>
			</div>
			{problem && <p className="text-sm font-medium text-late">{problem}</p>}
			{!unchanged && (
				<Button type="submit" className="self-start" disabled={!!problem || update.isPending}>
					Save hours
				</Button>
			)}
			{update.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("Your hours did not change", update.error)}
				</p>
			)}
		</form>
	)
}

export function OwnerHoursPanel() {
	const { data: settings } = useSuspenseQuery(getSettingsQueryOptions())

	return (
		<Panel title="Your hours" aside="Japan time">
			<HoursForm
				key={`${settings.hoursStart}-${settings.hoursEnd}-${settings.plateGapMinutes}`}
				saved={settings}
			/>
			<p className="text-xs text-muted-foreground">
				spooled starts runs only in these hours, with the gap between runs for clearing the plate. A
				run may still print through the night.
			</p>
		</Panel>
	)
}
