import { OpenApi } from "effect/http-api"
import { Api } from "../src/presentation/http/api"

const target = Bun.argv[2]

if (!target) {
	console.error("Usage: bun scripts/write-openapi.ts <path>")
	process.exit(1)
}

await Bun.write(target, `${JSON.stringify(OpenApi.fromApi(Api), null, "\t")}\n`)
