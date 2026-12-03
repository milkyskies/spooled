import { queryOptions } from "@tanstack/react-query"
import { ColourNames } from "@/models/colour-names"
import { spoolsGetColourNames } from "@/services/api/_generated/spooled"
import { spoolKeys } from "./spool-keys"

export const getColourNamesQueryOptions = () =>
	queryOptions({
		queryKey: spoolKeys.colourNames(),
		queryFn: async () => {
			const body = await spoolsGetColourNames()

			return ColourNames.fromApi(body)
		},
		refetchInterval: 1000 * 60,
	})
