import { createOptimisticMutationHook } from "@/lib/query/create-optimistic-mutation-hook"
import { Settings } from "@/models/settings"
import {
	type SettingsUpdateSettingsBody,
	settingsUpdateSettings,
} from "@/services/api/_generated/spooled"
import { queueKeys } from "@/services/api/queue/queue-keys"
import { settingsKeys } from "./settings-keys"

export const useUpdateSettings = createOptimisticMutationHook<
	void,
	SettingsUpdateSettingsBody,
	unknown,
	Settings | undefined
>({
	mutationFn: async (changes) => {
		await settingsUpdateSettings(changes)
	},
	optimistic: {
		cancelQueries: [settingsKeys.detail()],
		getCacheData: (client) => client.getQueryData<Settings>(settingsKeys.detail()),
		updateCache: (client, changes, current) => {
			if (current)
				client.setQueryData(settingsKeys.detail(), new Settings({ ...current, ...changes }))

			return current
		},
		rollbackCache: (client, saved) => client.setQueryData(settingsKeys.detail(), saved),
	},
	// The owner's hours and the plate gap move every planned start.
	invalidateKeys: () => [settingsKeys.detail(), queueKeys.all],
})
