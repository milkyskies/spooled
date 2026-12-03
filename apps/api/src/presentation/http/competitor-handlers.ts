import { Effect } from "effect"
import { HttpApiBuilder } from "effect/http-api"
import { deleteCompetitorSnapshot } from "../../application/use-case/delete-competitor-snapshot"
import { listCompetitorSnapshots } from "../../application/use-case/list-competitor-snapshots"
import { saveCompetitorSnapshot } from "../../application/use-case/save-competitor-snapshot"
import { Api } from "./api"
import { httpFailure } from "./http-failure"

export const CompetitorsHandlersLive = HttpApiBuilder.group(Api, "competitors", (handlers) =>
	handlers
		.handle("listCompetitorSnapshots", ({ params }) =>
			listCompetitorSnapshots(params).pipe(Effect.mapError(httpFailure)),
		)
		.handle("saveCompetitorSnapshot", ({ params, payload }) =>
			saveCompetitorSnapshot({ ...params, ...payload }).pipe(Effect.mapError(httpFailure)),
		)
		.handle("deleteCompetitorSnapshot", ({ params }) =>
			deleteCompetitorSnapshot(params).pipe(Effect.mapError(httpFailure)),
		),
)
