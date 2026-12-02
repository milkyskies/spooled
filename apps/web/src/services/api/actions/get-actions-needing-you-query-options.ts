import { queryOptions } from "@tanstack/react-query"
import { Action } from "@/models/action"
import { actionsListActions } from "@/services/api/_generated/spooled"
import { actionKeys } from "./action-keys"

export const getActionsNeedingYouQueryOptions = () =>
	queryOptions({
		queryKey: actionKeys.needingYou(),
		queryFn: async () => {
			const response = await actionsListActions({ states: ["gave_up", "too_late"] })

			return response.data.map(Action.fromApi)
		},
		refetchInterval: 1000 * 30,
	})
