import { queryOptions } from "@tanstack/react-query"
import { ColourNames } from "@/models/colour-names"
import { spoolsGetColourNames } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { spoolKeys } from "./spool-keys"

export const getColourNamesQueryOptions = () =>
	queryOptions({
		queryKey: spoolKeys.colourNames(),
		queryFn: async () => {
			const response = await spoolsGetColourNames()

			if (response.status !== 200) {
				throw new UnexpectedResponse("GetColourNames", response.status, response.data)
			}

			return ColourNames.fromApi(response.data)
		},
		refetchInterval: 1000 * 60,
	})
