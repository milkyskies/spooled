import { failureFixtureText } from "../src/presentation/http/failure-fixture"

const target = Bun.argv[2]

if (!target) {
	console.error("Usage: bun scripts/write-failure-fixture.ts <path>")
	process.exit(1)
}

await Bun.write(target, failureFixtureText())
