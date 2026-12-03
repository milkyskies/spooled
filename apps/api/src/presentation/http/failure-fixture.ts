import { failureOf } from "../../domain/models/failure"
import { failureSamples } from "../../domain/models/failure-samples"
import { statusOf } from "./http-failure"

// The web app tests its decoding against every failure the API can answer with, so this list is written to a file the web app reads.
export const failureFixture = () =>
	failureSamples.map((sample) => ({
		status: statusOf[sample.category],
		failure: failureOf(sample),
	}))

export const failureFixtureText = () => `${JSON.stringify(failureFixture(), null, "\t")}\n`
