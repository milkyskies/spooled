import { queryOptions } from "@tanstack/react-query"
import { Task } from "@/models/task"
import { tasksListTasks } from "@/services/api/_generated/spooled"
import { taskKeys } from "./task-keys"

// Open and done tasks come in one list, so a ticked task never waits for a second request to appear.
export const getTasksQueryOptions = () =>
	queryOptions({
		queryKey: taskKeys.list(),
		queryFn: async () => {
			const body = await tasksListTasks({ state: "all" })

			return body.map(Task.fromApi)
		},
	})
