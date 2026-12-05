import { useSuspenseQuery } from "@tanstack/react-query"
import { AlertList } from "@/features/alerts/components/alert-list"
import { EventsPanel } from "@/features/alerts/components/events-panel"
import { HumidityLimitPanel } from "@/features/alerts/components/humidity-limit-panel"
import { PhonesPanel } from "@/features/alerts/components/phones-panel"
import { QuietHoursPanel } from "@/features/alerts/components/quiet-hours-panel"
import { ThisPhonePanel } from "@/features/alerts/components/this-phone-panel"
import { Panel } from "@/features/shared/components/panel"
import { getAlertOverviewQueryOptions } from "@/services/api/alert/get-alert-overview-query-options"

// A delivery changes from waiting to delivered within seconds.
const useAlertOverview = () =>
	useSuspenseQuery({ ...getAlertOverviewQueryOptions(), refetchInterval: 5000 }).data

function NotSetUp(props: { title: string }) {
	return (
		<Panel title={props.title}>
			<p className="text-sm">
				Alerts are not set up. The server needs its push keys before a phone can receive them.
			</p>
		</Panel>
	)
}

export function ThisPhoneAlerts() {
	const data = useAlertOverview()

	if (data.publicKey === undefined) return <NotSetUp title="Alerts on this phone" />

	return <ThisPhonePanel publicKey={data.publicKey} phones={data.phones} />
}

export function AlertRules() {
	const data = useAlertOverview()

	if (data.publicKey === undefined) return <NotSetUp title="Send an alert when" />

	return (
		<div className="flex flex-col gap-8">
			<EventsPanel settings={data.settings} />
			<HumidityLimitPanel limit={data.settings.humidityLimitPercent} />
			<QuietHoursPanel quietHours={data.settings.quietHours} />
		</div>
	)
}

export function AlertPhones() {
	const data = useAlertOverview()

	if (data.publicKey === undefined) return <NotSetUp title="Phones" />

	return <PhonesPanel phones={data.phones} />
}

export function AlertHistory() {
	const data = useAlertOverview()

	return <AlertList alerts={data.alerts} />
}
