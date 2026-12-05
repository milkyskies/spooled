import { Effect, Layer, Option, Redacted } from "effect"
import { ErrorInbox, type ErrorReport } from "../../domain/services/error-inbox"
import { ErrorInboxConfig } from "../config"
import { sendError } from "./send-error"

// With ERROR_INBOX_URL and ERROR_INBOX_TOKEN both set, each report is one POST. With either unset, reports go nowhere and nothing is logged. A send that fails is logged as a warning and never fails the caller.
export const ErrorInboxLive = Layer.effect(
	ErrorInbox,
	Effect.gen(function* () {
		const { url, token } = yield* ErrorInboxConfig

		if (Option.isNone(url) || Option.isNone(token)) return { report: () => Effect.void }

		const address = url.value
		const secret = token.value

		return {
			report: (report: ErrorReport) =>
				Effect.tryPromise(() => sendError(address, Redacted.value(secret), report)).pipe(
					Effect.catch((error) =>
						Effect.logWarning(
							`could not report ${report.kind} to the error inbox: ${error.cause instanceof Error ? error.cause.message : "unknown error"}`,
						),
					),
				),
		}
	}),
)
