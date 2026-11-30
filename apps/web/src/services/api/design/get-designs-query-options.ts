import { queryOptions } from "@tanstack/react-query"
import { Design } from "@/models/design"
import { designsListDesigns } from "@/services/api/_generated/spooled"
import { designKeys } from "./design-keys"

export const getDesignsQueryOptions = () =>
	queryOptions({
		queryKey: designKeys.list(),
		queryFn: async () => {
			const response = await designsListDesigns()

			return response.data.map(Design.fromApi)
		},
	})
