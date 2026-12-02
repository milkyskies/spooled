import { useSuspenseQuery } from "@tanstack/react-query"
import { AlertList } from "@/features/alerts/components/alert-list"
import { EventsPanel } from "@/features/alerts/components/events-panel"
import { HumidityLimitPanel } from "@/features/alerts/components/humidity-limit-panel"
import { PhonesPanel } from "@/features/alerts/components/phones-panel"
import { QuietHoursPanel } from "@/features/alerts/components/quiet-hours-panel"
import { ThisPhonePanel } from "@/features/alerts/components/this-phone-panel"
import { Panel } from "@/features/shared/components/panel"
import { getAlertOverviewQueryOptions } from "@/services/api/alert/get-alert-overview-query-options"

export function Alerts() {
	// A delivery changes from waiting to delivered within seconds.
	const { data } = useSuspenseQuery({ ...getAlertOverviewQueryOptions(), refetchInterval: 5000 })

	return (
		<div className="grid items-start gap-6 lg:grid-cols-2">
			<div className="flex min-w-0 flex-col gap-6">
				{data.publicKey === undefined ? (
					<Panel title="Alerts on this phone">
						<p className="text-sm">
							Alerts are not set up. The server needs its push keys before a phone can receive them.
						</p>
					</Panel>
				) : (
					<>
						<ThisPhonePanel publicKey={data.publicKey} phones={data.phones} />
						<EventsPanel settings={data.settings} />
						<HumidityLimitPanel limit={data.settings.humidityLimitPercent} />
						<QuietHoursPanel quietHours={data.settings.quietHours} />
						<PhonesPanel phones={data.phones} />
					</>
				)}
			</div>
			<div className="min-w-0">
				<AlertList alerts={data.alerts} />
			</div>
		</div>
	)
}
