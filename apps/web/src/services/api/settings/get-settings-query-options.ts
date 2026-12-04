import { queryOptions } from "@tanstack/react-query"
import { Settings } from "@/models/settings"
import { settingsGetSettings } from "@/services/api/_generated/spooled"
import { settingsKeys } from "./settings-keys"

export const getSettingsQueryOptions = () =>
	queryOptions({
		queryKey: settingsKeys.detail(),
		queryFn: async () => Settings.fromApi(await settingsGetSettings()),
	})
