import { useMutation, useQueryClient } from "@tanstack/react-query"
import { queuePlanQueue } from "@/services/api/_generated/spooled"
import { queueKeys } from "./queue-keys"

export const usePlanQueue = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async () => {
			const body = await queuePlanQueue()

			return body.added.length
		},
		onSettled: () => queryClient.invalidateQueries({ queryKey: queueKeys.all }),
	})
}
