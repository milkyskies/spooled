import { queryOptions } from "@tanstack/react-query"
import { PlateVersion } from "@/models/plate-version"
import { plateVersionsListPlateVersions } from "@/services/api/_generated/spooled"
import { plateKeys } from "./plate-keys"

export const getPlateVersionsQueryOptions = (plateId: string) =>
	queryOptions({
		queryKey: plateKeys.versionsOf(plateId),
		queryFn: async () => {
			const body = await plateVersionsListPlateVersions(plateId)

			return body.map(PlateVersion.fromApi)
		},
	})
