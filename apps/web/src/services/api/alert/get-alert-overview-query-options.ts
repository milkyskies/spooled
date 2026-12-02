import { queryOptions } from "@tanstack/react-query"
import { AlertOverview } from "@/models/alert"
import { alertsGetAlertOverview } from "@/services/api/_generated/spooled"
import { alertKeys } from "./alert-keys"

export const getAlertOverviewQueryOptions = () =>
	queryOptions({
		queryKey: alertKeys.overview(),
		queryFn: async () => {
			const response = await alertsGetAlertOverview()

			return AlertOverview.fromApi(response.data)
		},
	})
