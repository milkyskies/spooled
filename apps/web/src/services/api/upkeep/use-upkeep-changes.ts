import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
	type UpkeepCreateUpkeepTaskBody,
	upkeepCreateUpkeepTask,
	upkeepDeleteUpkeepLogEntry,
	upkeepDeleteUpkeepTask,
	upkeepMarkUpkeepDone,
	upkeepSetPrinterBaseline,
} from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { upkeepKeys } from "./upkeep-keys"

const useChange = <Values>(
	name: string,
	expected: number,
	send: (values: Values) => Promise<{ readonly status: number; readonly data: unknown }>,
) => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (values: Values) => {
			const response = await send(values)

			if (response.status !== expected) {
				throw new UnexpectedResponse(name, response.status, response.data)
			}
		},
		onSettled: () => queryClient.invalidateQueries({ queryKey: upkeepKeys.all }),
	})
}

export const useCreateUpkeepTask = () =>
	useChange("CreateUpkeepTask", 201, (body: UpkeepCreateUpkeepTaskBody) =>
		upkeepCreateUpkeepTask(body),
	)

export const useMarkUpkeepDone = () =>
	useChange("MarkUpkeepDone", 200, (values: { id: string; comment: string | undefined }) =>
		upkeepMarkUpkeepDone(values.id, { comment: values.comment ?? null }),
	)

export const useDeleteUpkeepTask = () =>
	useChange("DeleteUpkeepTask", 204, (id: string) => upkeepDeleteUpkeepTask(id))

export const useDeleteUpkeepLogEntry = () =>
	useChange("DeleteUpkeepLogEntry", 204, (id: string) => upkeepDeleteUpkeepLogEntry(id))

export const useSetPrinterBaseline = () =>
	useChange("SetPrinterBaseline", 204, (hours: number) => upkeepSetPrinterBaseline({ hours }))
