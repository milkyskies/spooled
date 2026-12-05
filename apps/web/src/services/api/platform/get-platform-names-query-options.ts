import { queryOptions } from "@tanstack/react-query"
import { platformsListPlatforms } from "@/services/api/_generated/spooled"
import { platformKeys } from "./platform-keys"

export const getPlatformNamesQueryOptions = () =>
	queryOptions({
		queryKey: platformKeys.list(),
		queryFn: async () => {
			const body = await platformsListPlatforms()

			return new Map<string, string>(body.map((platform) => [platform.key, platform.name]))
		},
	})
