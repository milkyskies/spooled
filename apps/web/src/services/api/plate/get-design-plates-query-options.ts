import { queryOptions } from "@tanstack/react-query"
import { Plate } from "@/models/plate"
import { platesListPlates } from "@/services/api/_generated/spooled"
import { plateKeys } from "./plate-keys"

export const getDesignPlatesQueryOptions = (designSlug: string) =>
	queryOptions({
		queryKey: plateKeys.ofDesign(designSlug),
		queryFn: async () => {
			const body = await platesListPlates({ designSlug })

			return body.map(Plate.fromApi)
		},
	})
