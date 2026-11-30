import { queryOptions } from "@tanstack/react-query"
import { Task } from "@/models/task"
import { tasksListTasks } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { taskKeys } from "./task-keys"

// Open and done tasks come in one list, so a ticked task never waits for a second request to appear.
export const getTasksQueryOptions = () =>
	queryOptions({
		queryKey: taskKeys.list(),
		queryFn: async () => {
			const response = await tasksListTasks({ state: "all" })

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListTasks", response.status, response.data)
			}

			return response.data.map(Task.fromApi)
		},
	})
