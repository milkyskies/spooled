import { createOptimisticMutationHook } from "@/lib/query/create-optimistic-mutation-hook"
import { AlertOverview, AlertSettings } from "@/models/alert"
import {
	type AlertsUpdateAlertSettingsBody,
	alertsUpdateAlertSettings,
} from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { alertKeys } from "./alert-keys"

// A null turns quiet hours or the humidity limit off, and a change that leaves one out keeps it as it is.
const changed = (settings: AlertSettings, changes: AlertsUpdateAlertSettingsBody) =>
	new AlertSettings({
		...settings,
		...changes,
		quietHours:
			changes.quietHours === undefined ? settings.quietHours : (changes.quietHours ?? undefined),
		humidityLimitPercent:
			changes.humidityLimitPercent === undefined
				? settings.humidityLimitPercent
				: (changes.humidityLimitPercent ?? undefined),
	})

export const useUpdateAlertSettings = createOptimisticMutationHook<
	void,
	AlertsUpdateAlertSettingsBody,
	unknown,
	AlertOverview | undefined
>({
	mutationFn: async (changes) => {
		const response = await alertsUpdateAlertSettings(changes)

		if (response.status !== 200) {
			throw new UnexpectedResponse("UpdateAlertSettings", response.status, response.data)
		}
	},
	optimistic: {
		cancelQueries: [alertKeys.overview()],
		getCacheData: (client) => client.getQueryData<AlertOverview>(alertKeys.overview()),
		updateCache: (client, changes, current) => {
			client.setQueryData<AlertOverview>(alertKeys.overview(), (overview) =>
				overview
					? new AlertOverview({ ...overview, settings: changed(overview.settings, changes) })
					: overview,
			)

			return current
		},
		rollbackCache: (client, saved) => client.setQueryData(alertKeys.overview(), saved),
	},
	invalidateKeys: () => [alertKeys.overview()],
})
