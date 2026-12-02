import { useMutation, useQueryClient } from "@tanstack/react-query"
import { queuePlanQueue } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { queueKeys } from "./queue-keys"

export const usePlanQueue = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async () => {
			const response = await queuePlanQueue()

			if (response.status !== 200) {
				throw new UnexpectedResponse("PlanQueue", response.status, response.data)
			}

			return response.data.added.length
		},
		onSettled: () => queryClient.invalidateQueries({ queryKey: queueKeys.all }),
	})
}
