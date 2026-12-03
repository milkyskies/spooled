import { queryOptions } from "@tanstack/react-query"
import { CompetitorSnapshot } from "@/models/competitor-snapshot"
import { competitorsListCompetitorSnapshots } from "@/services/api/_generated/spooled"
import { competitorKeys } from "./competitor-keys"

export const getCompetitorSnapshotsQueryOptions = (listingId: string) =>
	queryOptions({
		queryKey: competitorKeys.ofListing(listingId),
		queryFn: async () => {
			const body = await competitorsListCompetitorSnapshots(listingId)

			return body.map(CompetitorSnapshot.fromApi)
		},
	})
