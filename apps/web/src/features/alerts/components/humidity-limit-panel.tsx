import { type FormEvent, useId, useState } from "react"
import { Panel } from "@/features/shared/components/panel"
import { problemText } from "@/features/shared/problem-text"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import { useUpdateAlertSettings } from "@/services/api/alert/use-update-alert-settings"

interface HumidityLimitPanelProps {
	limit: number | undefined
}

const lowest = 1
const highest = 99

// An empty field means no limit.
const parsed = (draft: string): number | null | undefined => {
	if (draft.trim() === "") return null

	const percent = Number(draft)

	return Number.isInteger(percent) && percent >= lowest && percent <= highest ? percent : undefined
}

interface LimitFormProps {
	saved: number | undefined
	waiting: boolean
	onSave: (limit: number | null) => void
}

function LimitForm(props: LimitFormProps) {
	const id = useId()
	const [draft, setDraft] = useState(props.saved === undefined ? "" : String(props.saved))
	const limit = parsed(draft)
	const unchanged = limit === (props.saved ?? null)

	const save = (event: FormEvent) => {
		event.preventDefault()

		if (limit === undefined || unchanged) return

		props.onSave(limit)
	}

	return (
		<form className="flex flex-col gap-2" onSubmit={save}>
			<Field>
				<FieldLabel htmlFor={id}>Limit, in percent</FieldLabel>
				<Input
					id={id}
					inputMode="numeric"
					autoComplete="off"
					placeholder="No limit"
					value={draft}
					onChange={(event) => setDraft(event.target.value)}
				/>
			</Field>
			{limit === undefined && (
				<p className="text-sm font-medium text-late">
					Enter a whole number from {lowest} to {highest}, or leave it empty for no limit.
				</p>
			)}
			{!unchanged && (
				<Button
					type="submit"
					className="self-start"
					disabled={limit === undefined || props.waiting}
				>
					Save limit
				</Button>
			)}
		</form>
	)
}

export function HumidityLimitPanel(props: HumidityLimitPanelProps) {
	const update = useUpdateAlertSettings({ optimistic: true })

	return (
		<Panel title="AMS humidity limit">
			<LimitForm
				key={props.limit ?? "none"}
				saved={props.limit}
				waiting={update.isPending}
				onSave={(humidityLimitPercent) => update.mutate({ humidityLimitPercent })}
			/>
			<p className="text-xs text-muted-foreground">
				The humidity alert above fires for an AMS that stays over this limit for 15 minutes while it
				is not drying. With no limit it never fires.
			</p>
			{update.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("The limit did not change", update.error)}
				</p>
			)}
		</Panel>
	)
}
