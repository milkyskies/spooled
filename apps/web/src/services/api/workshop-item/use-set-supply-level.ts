import { createOptimisticMutationHook } from "@/lib/query/create-optimistic-mutation-hook"
import { type SupplyLevel, WorkshopItem } from "@/models/workshop-item"
import { workshopItemsUpdateWorkshopItem } from "@/services/api/_generated/spooled"
import { UnexpectedResponse } from "@/services/api/unexpected-response"
import { workshopItemKeys } from "./workshop-item-keys"

interface SetSupplyLevelVariables {
	readonly id: string
	readonly level: SupplyLevel
}

const withLevel = (
	items: ReadonlyArray<WorkshopItem> | undefined,
	id: string,
	level: SupplyLevel | undefined,
) => items?.map((item) => (item.id === id ? new WorkshopItem({ ...item, level }) : item))

export const useSetSupplyLevel = createOptimisticMutationHook<
	void,
	SetSupplyLevelVariables,
	unknown,
	ReadonlyArray<WorkshopItem> | undefined
>({
	mutationFn: async (variables) => {
		const response = await workshopItemsUpdateWorkshopItem(variables.id, {
			level: variables.level,
		})

		if (response.status !== 200) {
			throw new UnexpectedResponse("UpdateWorkshopItem", response.status, response.data)
		}
	},
	optimistic: {
		cancelQueries: [workshopItemKeys.list()],
		getCacheData: (client) =>
			client.getQueryData<ReadonlyArray<WorkshopItem>>(workshopItemKeys.list()),
		updateCache: (client, variables, current) => {
			client.setQueryData<ReadonlyArray<WorkshopItem>>(workshopItemKeys.list(), (items) =>
				withLevel(items, variables.id, variables.level),
			)

			return current
		},
		// Only the failed item goes back, so another supply tapped in the meantime keeps its new level.
		rollbackCache: (client, saved, variables) => {
			const before = saved?.find((item) => item.id === variables.id)

			if (!before) return

			client.setQueryData<ReadonlyArray<WorkshopItem>>(workshopItemKeys.list(), (items) =>
				withLevel(items, variables.id, before.level),
			)
		},
	},
	invalidateKeys: () => [workshopItemKeys.list()],
})
