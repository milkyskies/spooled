import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { DesignId } from "../models/design"
import { PlateRecord } from "../models/plate"
import { PlateId } from "../models/plate-id"
import { Slug } from "../models/values"
import { setStartedAt } from "./plate-set"

const plate = (created: string, outputsChanged?: string) =>
	new PlateRecord({
		id: PlateId.make("01902d4e-7a1c-7c3f-bf2a-0000000000c1"),
		designId: DesignId.make("01902d4e-7a1c-7c3f-bf2a-0000000000b1"),
		designSlug: Slug.make("hotel"),
		name: "body",
		minutes: Option.none(),
		notes: Option.none(),
		outputs: [],
		filaments: [],
		slice: Option.none(),
		outputsChangedAt: Option.map(
			Option.fromUndefinedOr(outputsChanged),
			(changed) => new Date(changed),
		),
		nozzleDiameterMm: Option.none(),
		bedType: Option.none(),
		createdAt: new Date(created),
		updatedAt: new Date(created),
	})

describe("setStartedAt", () => {
	it("starts over when the newest plate was created", () => {
		expect(setStartedAt([plate("2026-09-01"), plate("2026-10-01")])).toEqual(new Date("2026-10-01"))
	})

	it("starts over when an older plate joined the set by changing what it prints", () => {
		expect(setStartedAt([plate("2026-08-01", "2026-11-01"), plate("2026-10-01")])).toEqual(
			new Date("2026-11-01"),
		)
	})
})
