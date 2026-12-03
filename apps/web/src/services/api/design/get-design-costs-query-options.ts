import { queryOptions } from "@tanstack/react-query"
import { DesignCosts } from "@/models/design-costs"
import { designsGetDesignCosts } from "@/services/api/_generated/spooled"
import { designKeys } from "./design-keys"

export const getDesignCostsQueryOptions = (slug: string) =>
	queryOptions({
		queryKey: designKeys.costsOf(slug),
		queryFn: async () => {
			const body = await designsGetDesignCosts(slug)

			return DesignCosts.fromApi(body)
		},
	})
