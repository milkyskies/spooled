import { useMutation, useQueryClient } from "@tanstack/react-query"
import { tasksUpdateTask } from "@/services/api/_generated/spooled"
import { designKeys } from "@/services/api/design/design-keys"
import { plateKeys } from "@/services/api/plate/plate-keys"
import { queueKeys } from "@/services/api/queue/queue-keys"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { taskKeys } from "./task-keys"
import type { TaskValues } from "./use-create-task"

interface UpdateTaskVariables {
	readonly id: string
	readonly values?: Omit<TaskValues, "neededBeforePlateIds">
	readonly neededBeforePlateIds?: ReadonlyArray<string>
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
				...(variables.neededBeforePlateIds && {
					neededBeforePlateIds: [...variables.neededBeforePlateIds],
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
			// Open tasks decide whether a plate is ready.
			void queryClient.invalidateQueries({ queryKey: plateKeys.all })
			void queryClient.invalidateQueries({ queryKey: queueKeys.list() })

			return queryClient.invalidateQueries({ queryKey: taskKeys.list() })
		},
	})
}
