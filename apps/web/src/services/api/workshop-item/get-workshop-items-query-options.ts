import { queryOptions } from "@tanstack/react-query"
import { WorkshopItem } from "@/models/workshop-item"
import { workshopItemsListWorkshopItems } from "@/services/api/_generated/spooled"
import { workshopItemKeys } from "./workshop-item-keys"

export const getWorkshopItemsQueryOptions = () =>
	queryOptions({
		queryKey: workshopItemKeys.list(),
		queryFn: async () => {
			const response = await workshopItemsListWorkshopItems()

			return response.data.map(WorkshopItem.fromApi)
		},
	})
