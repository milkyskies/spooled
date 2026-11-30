import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query"
import { Task, TaskTick } from "@/models/task"
import { tasksCompleteTask, tasksReopenTask } from "@/services/api/_generated/spooled"
import { designKeys } from "@/services/api/design/design-keys"
import { plateKeys } from "@/services/api/plate/plate-keys"
import { queueKeys } from "@/services/api/queue/queue-keys"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { taskKeys } from "./task-keys"

interface TickTaskOptions {
	readonly onError: (tick: TaskTick) => void
}

export const useTickTask = (options: TickTaskOptions) => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationKey: taskKeys.ticks(),
		// Ticks go out one at a time, so a tick and its undo reach the server in the order of the taps.
		scope: { id: "task-ticks" },
		// The default holds a request back while the browser is offline, which would show a tick as done that may never be sent.
		networkMode: "always",
		mutationFn: async (tick: TaskTick) => {
			const response = await (tick.done ? tasksCompleteTask(tick.id) : tasksReopenTask(tick.id))

			if (response.status !== 200) {
				throw new UnexpectedResponse("TickTask", response.status, response.data)
			}

			return Task.fromApi(response.data)
		},
		// The answer is stored before the tick stops being pending, so the task never flashes back in between.
		onSuccess: async (stored) => {
			await queryClient.cancelQueries({ queryKey: taskKeys.list() })

			queryClient.setQueryData<ReadonlyArray<Task>>(taskKeys.list(), (tasks) =>
				tasks?.map((task) => (task.id === stored.id ? stored : task)),
			)
		},
		onError: (_error, tick) => options.onError(tick),
		onSettled: () => {
			// This tick still counts as running here. The last one refetches for all of them.
			if (queryClient.isMutating({ mutationKey: taskKeys.ticks() }) > 1) return

			void queryClient.invalidateQueries({ queryKey: taskKeys.list() })
			void queryClient.invalidateQueries({ queryKey: designKeys.list() })
			// Open tasks decide whether a plate is ready.
			void queryClient.invalidateQueries({ queryKey: plateKeys.all })
			void queryClient.invalidateQueries({ queryKey: queueKeys.list() })
		},
	})
}

// In the order of the taps.
export const usePendingTicks = (): ReadonlyArray<TaskTick> =>
	useMutationState({
		filters: { mutationKey: taskKeys.ticks(), status: "pending" },
		select: (mutation) => mutation.state.variables,
	}).filter((variables) => variables instanceof TaskTick)
