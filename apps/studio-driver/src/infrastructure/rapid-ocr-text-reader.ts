import { Effect, Layer, Schema } from "effect"
import { TextReader } from "../domain/services/cua-driver"
import { TextLine } from "../domain/services/screen-text"
import { DesktopHelper, type HelperRequest, helperCall } from "./desktop-helper"

const ScoredLines = Schema.Array(Schema.Struct({ ...TextLine.fields, score: Schema.Number }))

// Reads text with RapidOCR in the Linux helper. RapidOCR sometimes drops a space ("Printplate"), so the driver matches labels with spaces ignored.
export const RapidOcrTextReaderLive = Layer.effect(
	TextReader,
	Effect.gen(function* () {
		const helper = yield* DesktopHelper

		const ocr = (request: Omit<Extract<HelperRequest, { op: "ocr" }>, "op">) =>
			helperCall({ op: "ocr", ...request }, ScoredLines).pipe(
				Effect.map((lines) =>
					lines.map(({ text, x, y, width, height }) => ({ text, x, y, width, height })),
				),
				Effect.provideService(DesktopHelper, helper),
			)

		return TextReader.of({
			read: (png) => ocr({ png: Buffer.from(png).toString("base64") }),
			readRegion: (png, region, scale) =>
				ocr({ png: Buffer.from(png).toString("base64"), crop: region, scale }),
		})
	}),
)
