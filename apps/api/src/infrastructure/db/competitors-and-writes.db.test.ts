import { describe, expect, layer } from "@effect/vitest"
import { sql } from "drizzle-orm"
import { makeWithDefaults } from "drizzle-orm/effect-postgres"
import { Duration, Effect, Option } from "effect"
import { TestClock } from "effect/testing"
import { CreateDesignInput, createDesign } from "../../application/use-case/create-design"
import { CreateListingInput, createListing } from "../../application/use-case/create-listing"
import { CreateProductInput, createProduct } from "../../application/use-case/create-product"
import { deleteCompetitorSnapshot } from "../../application/use-case/delete-competitor-snapshot"
import { listAgentWrites } from "../../application/use-case/list-agent-writes"
import { listAssistants } from "../../application/use-case/list-assistants"
import { listCompetitorSnapshots } from "../../application/use-case/list-competitor-snapshots"
import { recordAgentWrite } from "../../application/use-case/record-agent-write"
import {
	SaveCompetitorSnapshotInput,
	saveCompetitorSnapshot,
} from "../../application/use-case/save-competitor-snapshot"
import { CompetitorSnapshotNotFound } from "../../domain/models/competitor-snapshot-not-found"
import { ListingId } from "../../domain/models/listing"
import { ListingNotFound } from "../../domain/models/listing-not-found"
import { CurrentActor } from "../../domain/services/current-actor"
import { decoded, emptyDatabase, TestLive, testDatabaseUrl } from "./test-database"

const addDesign = decoded(CreateDesignInput, createDesign)
const addProduct = decoded(CreateProductInput, createProduct)
const addListing = decoded(CreateListingInput, createListing)
const saveSnapshot = decoded(SaveCompetitorSnapshotInput, saveCompetitorSnapshot)

const asKey = (name: string) => Effect.provideService(CurrentActor, { name })

const fresh = Effect.gen(function* () {
	const db = yield* makeWithDefaults()

	yield* emptyDatabase
	yield* db.execute(sql`truncate agent_write`)
})

const ourListing = Effect.gen(function* () {
	yield* addDesign({ slug: "shrimp-hotel", name: "Shrimp hotel" })
	yield* addProduct({ designSlug: "shrimp-hotel", sku: "SHRIMP-HOTEL", name: "Shrimp hotel" })

	return yield* addListing({
		platform: "minne",
		productSku: "SHRIMP-HOTEL",
		priceYen: 1200,
		status: "draft",
	})
})

const rival = (listingId: ListingId, priceYen: number, takenAt: string) =>
	saveSnapshot({
		listingId,
		shopName: "Rival shop",
		url: "https://minne.com/items/1",
		title: "Shrimp hotel, marble",
		priceYen,
		imageUrls: ["https://example.com/a.jpg"],
		takenAt,
	})

describe.skipIf(Option.isNone(testDatabaseUrl))("competitor snapshots and agent writes", () => {
	layer(TestLive, { concurrent: false })((it) => {
		it.effect("keeps each snapshot as history, newest first, with the key that saved it", () =>
			Effect.gen(function* () {
				yield* fresh
				const listing = yield* ourListing

				yield* rival(listing.id, 1500, "2026-11-01T10:00:00+09:00").pipe(asKey("moss"))
				yield* rival(listing.id, 1400, "2026-12-01T10:00:00+09:00").pipe(asKey("owner"))

				const history = yield* listCompetitorSnapshots({ listingId: listing.id })

				expect(history.map((snapshot) => [snapshot.priceYen, snapshot.savedBy])).toEqual([
					[1400, "owner"],
					[1500, "moss"],
				])
				expect(history[0]?.imageUrls).toEqual(["https://example.com/a.jpg"])
			}),
		)

		it.effect("refuses a snapshot for a listing that does not exist", () =>
			Effect.gen(function* () {
				yield* fresh

				const error = yield* rival(
					ListingId.make("00000000-0000-4000-8000-000000000000"),
					1000,
					"2026-12-01T10:00:00+09:00",
				).pipe(Effect.flip)

				expect(error).toBeInstanceOf(ListingNotFound)
			}),
		)

		it.effect("deletes one snapshot and says when it is already gone", () =>
			Effect.gen(function* () {
				yield* fresh
				const listing = yield* ourListing
				const saved = yield* rival(listing.id, 1500, "2026-11-01T10:00:00+09:00")

				yield* deleteCompetitorSnapshot({ id: saved.id })

				expect(yield* listCompetitorSnapshots({ listingId: listing.id })).toEqual([])
				expect(yield* deleteCompetitorSnapshot({ id: saved.id }).pipe(Effect.flip)).toBeInstanceOf(
					CompetitorSnapshotNotFound,
				)
			}),
		)

		it.effect("lists assistants by their last write and each record's writes", () =>
			Effect.gen(function* () {
				yield* fresh

				yield* recordAgentWrite({ tool: "UpdateListing", payload: { id: "l-1" } }).pipe(
					asKey("moss"),
				)
				yield* TestClock.adjust(Duration.seconds(1))
				yield* recordAgentWrite({ tool: "CreateDesign", payload: { slug: "shrimp-hotel" } }).pipe(
					asKey("muse"),
				)
				yield* TestClock.adjust(Duration.seconds(1))
				yield* recordAgentWrite({ tool: "UpdateDesign", payload: { slug: "shrimp-hotel" } }).pipe(
					asKey("muse"),
				)

				const assistants = yield* listAssistants()

				expect(assistants.map(({ name, writeCount }) => [name, writeCount])).toEqual([
					["muse", 2],
					["moss", 1],
				])

				const ofDesign = yield* listAgentWrites({
					subjectKind: "design",
					subjectRef: "shrimp-hotel",
				})

				expect(ofDesign.map(({ actor, tool }) => [actor, tool])).toEqual([
					["muse", "UpdateDesign"],
					["muse", "CreateDesign"],
				])

				const ofMoss = yield* listAgentWrites({ actor: "moss" })

				expect(
					ofMoss.map(({ tool, subjectKind }) => [tool, Option.getOrNull(subjectKind)]),
				).toEqual([["UpdateListing", "listing"]])
			}),
		)
	})
})
