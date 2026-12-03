import { Effect, Schema } from "effect"
import { Tool, Toolkit } from "effect/ai"
import {
	ListCompetitorSnapshotsInput,
	listCompetitorSnapshots,
} from "../../application/use-case/list-competitor-snapshots"
import {
	SaveCompetitorSnapshotInput,
	saveCompetitorSnapshot,
} from "../../application/use-case/save-competitor-snapshot"
import { CompetitorSnapshot } from "../../domain/models/competitor-snapshot"
import { Failure } from "../../domain/models/failure"
import { ListingNotFound } from "../../domain/models/listing-not-found"
import type { CompetitorSnapshotRepository } from "../../domain/repositories/competitor-snapshot-repository"
import type { ListingRepository } from "../../domain/repositories/listing-repository"
import type { FailureLog } from "../../domain/services/failure-log"
import type { IdGenerator } from "../../domain/services/id-generator"
import { answerTool } from "./tool-failure"

const SaveCompetitorSnapshotTool = Tool.make("SaveCompetitorSnapshot", {
	description:
		"Keep what one competitor's listing looked like now, next to one of our own listings, found by its id from ListListings: the shop name, the listing's web address, its title, its price in yen and the web addresses of its images. spooled never opens the page, so read it yourself first and send what it shows. Snapshots with the same address make one history, so save the same listing again on another day to record a change. takenAt is when the page looked like this, and leaving it out means now. Never invent a price or a title.",
	parameters: SaveCompetitorSnapshotInput,
	success: CompetitorSnapshot,
	failure: Failure,
})

const ListCompetitorSnapshotsTool = Tool.make("ListCompetitorSnapshots", {
	description:
		"Read the saved snapshots of competitors' listings kept next to one of our listings, found by its id from ListListings. Newest first. Snapshots with the same url are one competitor listing, so compare their priceYen and title over time to see how it changed.",
	parameters: ListCompetitorSnapshotsInput,
	success: Schema.Struct({ snapshots: Schema.Array(CompetitorSnapshot) }),
	failure: Failure,
}).annotate(Tool.Readonly, true)

export const CompetitorsToolkit = Toolkit.make(
	SaveCompetitorSnapshotTool,
	ListCompetitorSnapshotsTool,
)

export const CompetitorsToolHandlersLive = CompetitorsToolkit.toLayer(
	Effect.gen(function* () {
		const services = yield* Effect.context<
			FailureLog | ListingRepository | CompetitorSnapshotRepository | IdGenerator
		>()

		return {
			SaveCompetitorSnapshot: (input) => saveCompetitorSnapshot(input).pipe(answerTool(services)),
			ListCompetitorSnapshots: (input) =>
				listCompetitorSnapshots(input).pipe(
					Effect.map((snapshots) => ({ snapshots })),
					answerTool(services),
				),
		}
	}),
)
