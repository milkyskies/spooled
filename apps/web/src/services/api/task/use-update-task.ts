import { useMutation, useQueryClient } from "@tanstack/react-query"
import { tasksUpdateTask } from "@/services/api/_generated/spooled"
import { designKeys } from "@/services/api/design/design-keys"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { taskKeys } from "./task-keys"
import type { TaskValues } from "./use-create-task"

interface UpdateTaskVariables {
	readonly id: string
	readonly values?: TaskValues
	// null moves the task last.
	readonly beforeTaskId?: string | null
}

export const useUpdateTask = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (variables: UpdateTaskVariables) => {
			const response = await tasksUpdateTask(variables.id, {
				...(variables.values && {
					...variables.values,
					designSlug: variables.values.designSlug ?? null,
				}),
				...(variables.beforeTaskId !== undefined && { beforeTaskId: variables.beforeTaskId }),
			})

			if (response.status !== 200) {
				throw new UnexpectedResponse("UpdateTask", response.status, response.data)
			}
		},
		// Waiting for the list keeps the form busy until the change stands in it.
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: designKeys.list() })

			return queryClient.invalidateQueries({ queryKey: taskKeys.list() })
		},
	})
}
