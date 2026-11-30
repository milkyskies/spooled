import { queryOptions } from "@tanstack/react-query"
import { DesignCosts } from "@/models/design-costs"
import { designsListDesignCosts } from "@/services/api/_generated/spooled"
import { designKeys } from "./design-keys"

export const getAllDesignCostsQueryOptions = () =>
	queryOptions({
		queryKey: designKeys.costs(),
		queryFn: async () => {
			const response = await designsListDesignCosts()

			return response.data.map(DesignCosts.fromApi)
		},
	})
