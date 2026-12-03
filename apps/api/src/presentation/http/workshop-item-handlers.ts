import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createWorkshopItem } from "../../application/use-case/create-workshop-item"
import { deleteWorkshopItem } from "../../application/use-case/delete-workshop-item"
import { listWorkshopItems } from "../../application/use-case/list-workshop-items"
import { updateWorkshopItem } from "../../application/use-case/update-workshop-item"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const WorkshopItemsHandlersLive = HttpApiBuilder.group(Api, "workshopItems", (handlers) =>
	handlers
		.handle("listWorkshopItems", ({ query }) =>
			listWorkshopItems(query).pipe(Effect.mapError(httpFailure)),
		)
		.handle("createWorkshopItem", ({ payload }) =>
			createWorkshopItem(payload).pipe(Effect.mapError(httpFailure)),
		)
		.handle("updateWorkshopItem", ({ params, payload }) =>
			updateWorkshopItem({ ...payload, ...params }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("deleteWorkshopItem", ({ params }) =>
			deleteWorkshopItem(params).pipe(Effect.mapError(httpFailure)),
		),
)
