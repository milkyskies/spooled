import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { createListing } from "../../application/use-case/create-listing"
import { listListings } from "../../application/use-case/list-listings"
import { updateListing } from "../../application/use-case/update-listing"
import { Api } from "./api"

export const ListingsHandlersLive = HttpApiBuilder.group(Api, "listings", (handlers) =>
	handlers
		.handle("listListings", ({ query }) =>
			listListings(query).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("createListing", ({ payload }) =>
			createListing(payload).pipe(Effect.catchTag("DbError", (error) => Effect.die(error))),
		)
		.handle("updateListing", ({ params, payload }) =>
			updateListing({ ...params, ...payload }).pipe(
				Effect.catchTag("DbError", (error) => Effect.die(error)),
			),
		),
)
