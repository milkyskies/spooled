import { failureText } from "@/models/failure"
import { failureOfError } from "@/services/api/api-failure"

// What did not happen, then spooled's own words for why and what to do, in place of a bare "Try again".
export const problemText = (what: string, error: unknown) =>
	`${what}. ${failureText(failureOfError(error))}`
