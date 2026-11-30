import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createWorkshopItem } from "../../application/use-case/create-workshop-item"
import { deleteWorkshopItem } from "../../application/use-case/delete-workshop-item"
import { listWorkshopItems } from "../../application/use-case/list-workshop-items"
import { updateWorkshopItem } from "../../application/use-case/update-workshop-item"
import { Api } from "./api"

export const WorkshopItemsHandlersLive = HttpApiBuilder.group(Api, "workshopItems", (handlers) =>
	handlers
		.handle("listWorkshopItems", ({ query }) => listWorkshopItems(query).pipe(Effect.orDie))
		.handle("createWorkshopItem", ({ payload }) =>
			createWorkshopItem(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("updateWorkshopItem", ({ params, payload }) =>
			updateWorkshopItem({ ...payload, ...params }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		)
		.handle("deleteWorkshopItem", ({ params }) =>
			deleteWorkshopItem(params).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		),
)
