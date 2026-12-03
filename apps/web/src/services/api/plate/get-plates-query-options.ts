import { queryOptions } from "@tanstack/react-query"
import { Plate } from "@/models/plate"
import { platesListPlates } from "@/services/api/_generated/spooled"
import { plateKeys } from "./plate-keys"

export const getPlatesQueryOptions = () =>
	queryOptions({
		queryKey: plateKeys.list(),
		queryFn: async () => {
			const body = await platesListPlates()

			return body.map(Plate.fromApi)
		},
	})
