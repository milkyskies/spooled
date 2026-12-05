import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { TaskWho } from "@/models/task"
import { tasksCreateTasks } from "@/services/api/_generated/spooled"
import { designKeys } from "@/services/api/design/design-keys"
import { plateKeys } from "@/services/api/plate/plate-keys"
import { queueKeys } from "@/services/api/queue/queue-keys"
import { taskKeys } from "./task-keys"

export interface TaskValues {
	readonly text: string
	readonly who: TaskWho
	readonly designSlug: string | undefined
	readonly waitingFor: string | undefined
	readonly neededBeforePlateIds: ReadonlyArray<string>
}

export const useCreateTask = () => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (values: TaskValues) => {
			await tasksCreateTasks({
				tasks: [
					{
						...values,
						designSlug: values.designSlug ?? null,
						waitingFor: values.waitingFor ?? null,
						neededBeforePlateIds: [...values.neededBeforePlateIds],
					},
				],
			})
		},
		// Waiting for the list keeps the form busy until the new task stands in it.
		onSuccess: () => queryClient.invalidateQueries({ queryKey: taskKeys.list() }),
		onSettled: () => {
			void queryClient.invalidateQueries({ queryKey: designKeys.list() })
			// Open tasks decide whether a plate is ready.
			void queryClient.invalidateQueries({ queryKey: plateKeys.all })
			void queryClient.invalidateQueries({ queryKey: queueKeys.list() })
		},
	})
}
