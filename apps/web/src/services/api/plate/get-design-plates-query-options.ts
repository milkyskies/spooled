import { queryOptions } from "@tanstack/react-query"
import { Plate } from "@/models/plate"
import { platesListPlates } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { plateKeys } from "./plate-keys"

export const getDesignPlatesQueryOptions = (designSlug: string) =>
	queryOptions({
		queryKey: plateKeys.ofDesign(designSlug),
		queryFn: async () => {
			const response = await platesListPlates({ designSlug })

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListPlates", response.status, response.data)
			}

			return response.data.map(Plate.fromApi)
		},
	})
