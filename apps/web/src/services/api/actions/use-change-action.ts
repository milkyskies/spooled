import { useMutation, useQueryClient } from "@tanstack/react-query"
import { actionsRetryAction, actionsSkipAction } from "@/services/api/_generated/spooled"
import { queueKeys } from "@/services/api/queue/queue-keys"
import { actionKeys } from "./action-keys"

export type ActionChange = "retry" | "skip"

export const useChangeAction = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: (input: { readonly id: string; readonly change: ActionChange }) =>
			input.change === "retry" ? actionsRetryAction(input.id) : actionsSkipAction(input.id),
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: actionKeys.all })
			void queryClient.invalidateQueries({ queryKey: queueKeys.all })
		},
	})
}
