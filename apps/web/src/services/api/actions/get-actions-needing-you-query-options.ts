import { queryOptions } from "@tanstack/react-query"
import { Action } from "@/models/action"
import { actionsListActions } from "@/services/api/_generated/spooled"
import { actionKeys } from "./action-keys"

export const getActionsNeedingYouQueryOptions = () =>
	queryOptions({
		queryKey: actionKeys.needingYou(),
		queryFn: async () => {
			const body = await actionsListActions({ states: ["gave_up"] })

			return body.map(Action.fromApi)
		},
		refetchInterval: 1000 * 30,
	})
