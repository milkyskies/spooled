import { alertEvents, eventLabels } from "@/features/alerts/alert-wording"
import { Panel } from "@/features/shared/components/panel"
import { problemText } from "@/features/shared/problem-text"
import { Checkbox } from "@/features/shared/ui/checkbox"
import type { AlertSettings } from "@/models/alert"
import { useUpdateAlertSettings } from "@/services/api/alert/use-update-alert-settings"

interface EventsPanelProps {
	settings: AlertSettings
}

export function EventsPanel(props: EventsPanelProps) {
	const update = useUpdateAlertSettings({ optimistic: true })

	return (
		<Panel title="Send an alert when">
			<ul className="divide-y tile px-3 py-1">
				{alertEvents.map((event) => (
					<li key={event}>
						{/* biome-ignore lint/a11y/noLabelWithoutControl: Base UI renders the checkbox input inside this label. */}
						<label className="flex min-h-11 cursor-pointer items-center gap-3 py-2 text-sm">
							<Checkbox
								checked={props.settings[event]}
								disabled={update.isPending}
								onCheckedChange={(checked) => update.mutate({ [event]: checked })}
							/>
							{eventLabels[event]}
						</label>
					</li>
				))}
			</ul>
			{update.isError && (
				<p role="alert" className="text-sm font-medium text-late">
					{problemText("The setting did not change", update.error)}
				</p>
			)}
		</Panel>
	)
}
