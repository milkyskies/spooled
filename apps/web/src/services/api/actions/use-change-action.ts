import { useMutation, useQueryClient } from "@tanstack/react-query"
import { actionsRetryAction, actionsSkipAction } from "@/services/api/_generated/spooled"
import { queueKeys } from "@/services/api/queue/queue-keys"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { actionKeys } from "./action-keys"

export type ActionChange = "retry" | "skip"

export const useChangeAction = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (input: { readonly id: string; readonly change: ActionChange }) => {
			const response =
				input.change === "retry"
					? await actionsRetryAction(input.id)
					: await actionsSkipAction(input.id)

			if (response.status !== 200) {
				throw new UnexpectedResponse("ChangeAction", response.status, response.data)
			}

			return response.data
		},
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: actionKeys.all })
			void queryClient.invalidateQueries({ queryKey: queueKeys.all })
		},
	})
}
