import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { failureFixture } from "./failure-fixture"

const webCopy = join(import.meta.dirname, "../../../../web/src/test/failure-fixture.json")

describe("the web app's copy of every failure", () => {
	it("matches what the API answers with; mise run api:generate writes it again", () => {
		expect(JSON.parse(readFileSync(webCopy, "utf8"))).toStrictEqual(
			JSON.parse(JSON.stringify(failureFixture())),
		)
	})
})
