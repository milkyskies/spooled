import { queryOptions } from "@tanstack/react-query"
import { PlateVersion } from "@/models/plate-version"
import { plateVersionsListPlateVersions } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { plateKeys } from "./plate-keys"

export const getPlateVersionsQueryOptions = (plateId: string) =>
	queryOptions({
		queryKey: plateKeys.versionsOf(plateId),
		queryFn: async () => {
			const response = await plateVersionsListPlateVersions(plateId)

			if (response.status !== 200) {
				throw new UnexpectedResponse("ListPlateVersions", response.status, response.data)
			}

			return response.data.map(PlateVersion.fromApi)
		},
	})
