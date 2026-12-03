import { useMutation, useQueryClient } from "@tanstack/react-query"
import {
	type UpkeepCreateUpkeepTaskBody,
	upkeepCreateUpkeepTask,
	upkeepDeleteUpkeepLogEntry,
	upkeepDeleteUpkeepTask,
	upkeepMarkUpkeepDone,
	upkeepSetPrinterBaseline,
} from "@/services/api/_generated/spooled"
import { upkeepKeys } from "./upkeep-keys"

const useChange = <Values>(send: (values: Values) => Promise<unknown>) => {
	const queryClient = useQueryClient()

	return useMutation({
		mutationFn: async (values: Values) => {
			await send(values)
		},
		onSettled: () => queryClient.invalidateQueries({ queryKey: upkeepKeys.all }),
	})
}

export const useCreateUpkeepTask = () =>
	useChange((body: UpkeepCreateUpkeepTaskBody) => upkeepCreateUpkeepTask(body))

export const useMarkUpkeepDone = () =>
	useChange((values: { id: string; comment: string | undefined }) =>
		upkeepMarkUpkeepDone(values.id, { comment: values.comment ?? null }),
	)

export const useDeleteUpkeepTask = () => useChange((id: string) => upkeepDeleteUpkeepTask(id))

export const useDeleteUpkeepLogEntry = () =>
	useChange((id: string) => upkeepDeleteUpkeepLogEntry(id))

export const useSetPrinterBaseline = () =>
	useChange((hours: number) => upkeepSetPrinterBaseline({ hours }))
