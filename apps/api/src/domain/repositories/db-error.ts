import { Data } from "effect"

// The database is the one place every request writes to, so a failed query is the server's trouble, not the caller's. A transaction rolls back on failure, which makes sending the request again safe.
export class DbError extends Data.TaggedError("DbError")<{
	readonly cause: unknown
}> {
	readonly category = "unavailable"
	readonly retry = "safe"
	readonly fix =
		"Check that Postgres runs on the home server; the failure log has the database's answer"

	override get message() {
		return "The database did not answer"
	}

	get detail() {
		return { cause: String(this.cause) }
	}
}
