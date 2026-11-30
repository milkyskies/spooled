import { queryOptions } from "@tanstack/react-query"
import { DesignCosts } from "@/models/design-costs"
import { designsGetDesignCosts } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { designKeys } from "./design-keys"

export const getDesignCostsQueryOptions = (slug: string) =>
	queryOptions({
		queryKey: designKeys.costsOf(slug),
		queryFn: async () => {
			const response = await designsGetDesignCosts(slug)

			if (response.status !== 200) {
				throw new UnexpectedResponse("GetDesignCosts", response.status, response.data)
			}

			return DesignCosts.fromApi(response.data)
		},
	})
