import { queryOptions } from "@tanstack/react-query"
import { CompetitorSnapshot } from "@/models/competitor-snapshot"
import { competitorsListCompetitorSnapshots } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { competitorKeys } from "./competitor-keys"

export const getCompetitorSnapshotsQueryOptions = (listingId: string) =>
	queryOptions({
		queryKey: competitorKeys.ofListing(listingId),
		queryFn: async () => {
			const response = await competitorsListCompetitorSnapshots(listingId)

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListCompetitorSnapshots", response.status, response.data)
			}

			return response.data.map(CompetitorSnapshot.fromApi)
		},
	})
