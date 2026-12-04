import { useSuspenseQuery } from "@tanstack/react-query"
import { useId, useState } from "react"
import { Panel } from "@/features/shared/components/panel"
import { Button } from "@/features/shared/ui/button"
import { Field, FieldLabel } from "@/features/shared/ui/field"
import { Input } from "@/features/shared/ui/input"
import { rowLines, rowsToShow } from "@/features/shelf/reorder-wording"
import { cn } from "@/lib/utils"
import type { ReorderSettings } from "@/models/reorder"
import { getReorderQueryOptions } from "@/services/api/spool/get-reorder-query-options"
import { useUpdateReorderSettings } from "@/services/api/spool/use-update-reorder-settings"

const wholeDays = /^\d{1,3}$/

interface SettingsFormProps {
	settings: ReorderSettings
}

function SettingsForm(props: SettingsFormProps) {
	const deliveryId = useId()
	const marginId = useId()
	const update = useUpdateReorderSettings()
	const [delivery, setDelivery] = useState(String(props.settings.deliveryDays))
	const [margin, setMargin] = useState(String(props.settings.marginDays))

	const valid = wholeDays.test(delivery) && wholeDays.test(margin)
	const changed =
		delivery !== String(props.settings.deliveryDays) || margin !== String(props.settings.marginDays)

	return (
		<form
			className="flex flex-col gap-3"
			onSubmit={(event) => {
				event.preventDefault()
				if (!valid || !changed) return
				update.mutate({ deliveryDays: Number(delivery), marginDays: Number(margin) })
			}}
		>
			<div className="grid grid-cols-2 gap-3">
				<Field>
					<FieldLabel htmlFor={deliveryId}>Days to arrive</FieldLabel>
					<Input
						id={deliveryId}
						inputMode="numeric"
						autoComplete="off"
						value={delivery}
						onChange={(event) => setDelivery(event.target.value)}
					/>
				</Field>
				<Field>
					<FieldLabel htmlFor={marginId}>Days to keep spare</FieldLabel>
					<Input
						id={marginId}
						inputMode="numeric"
						autoComplete="off"
						value={margin}
						onChange={(event) => setMargin(event.target.value)}
					/>
				</Field>
			</div>
			<Button type="submit" variant="outline" disabled={!valid || !changed || update.isPending}>
				Save reorder times
			</Button>
		</form>
	)
}

export function RunningLow() {
	const { data: forecast } = useSuspenseQuery(getReorderQueryOptions())
	const update = useUpdateReorderSettings()
	const [adjusting, setAdjusting] = useState(false)
	const shown = rowsToShow(forecast.rows)
	const { unwatched, settings } = forecast

	return (
		<Panel title="Running low" aside="A hint for ordering, nothing is ordered">
			{shown.length === 0 && (
				<p className="text-sm text-muted-foreground">Nothing is running low.</p>
			)}
			{shown.length > 0 && (
				<ul className="flex flex-col divide-y border-y">
					{shown.map((row) => (
						<li key={row.filamentKey} className="flex items-start justify-between gap-3 py-3">
							<div className="min-w-0">
								<p className="flex items-baseline gap-2 text-sm font-medium break-words">
									{row.filamentName}
									{row.state === "outSoon" && <span className="text-late">Out soon</span>}
								</p>
								<ul className="text-xs leading-snug text-muted-foreground">
									{rowLines(row).map((line) => (
										<li key={line} className={cn(line.startsWith("Order by") && "text-foreground")}>
											{line}
										</li>
									))}
								</ul>
							</div>
							<Button
								variant="outline"
								disabled={update.isPending}
								onClick={() => update.mutate({ stopWatching: [row.filamentKey] })}
							>
								Stop watching
							</Button>
						</li>
					))}
				</ul>
			)}
			{unwatched.length > 0 && (
				<ul className="flex flex-col gap-2">
					{unwatched.map((entry) => (
						<li key={entry.filamentKey} className="flex items-center justify-between gap-3 text-sm">
							<span className="min-w-0 break-words text-muted-foreground">
								{entry.filamentName} is not watched
							</span>
							<Button
								variant="outline"
								disabled={update.isPending}
								onClick={() => update.mutate({ startWatching: [entry.filamentKey] })}
							>
								Watch again
							</Button>
						</li>
					))}
				</ul>
			)}
			{adjusting ? (
				<SettingsForm settings={settings} />
			) : (
				<Button variant="outline" onClick={() => setAdjusting(true)}>
					Change the reorder times
				</Button>
			)}
		</Panel>
	)
}
