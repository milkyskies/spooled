import { existsSync, readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"
import { BunServices } from "@effect/platform-bun"
import { describe, expect, it } from "@effect/vitest"
import { ConfigProvider, Effect, Layer, Option } from "effect"
import { TextReader } from "../domain/services/cua-driver"
import { answerDialog, DialogAnswer } from "../domain/services/screen-text"
import { VisionTextReaderLive } from "./vision-text-reader"

const ocrPath = fileURLToPath(new URL("../../bin/ocr", import.meta.url))
const dialog = readFileSync(new URL("../../fixtures/light-dialog.png", import.meta.url))

const ReaderTest = VisionTextReaderLive.pipe(
	Layer.provide(BunServices.layer),
	Layer.provide(
		ConfigProvider.layer(ConfigProvider.fromUnknown({ STUDIO_DRIVER_OCR_PATH: ocrPath })),
	),
)

// Vision exists only on macOS, and the helper only after `pnpm build:ocr`.
describe.skipIf(process.platform !== "darwin" || !existsSync(ocrPath))(
	"Vision on Studio's light warning",
	() => {
		it.live("reads the custom-drawn buttons that accessibility cannot see", () =>
			Effect.gen(function* () {
				const lines = yield* TextReader.use((reader) => reader.read(new Uint8Array(dialog)))
				const answer = answerDialog(lines, "stop")

				// Neither drawn button carries out a stop, so the driver refuses and closes the dialog with its way out.
				expect(
					DialogAnswer.$match(answer, {
						Confirm: () => Option.none(),
						Refuse: ({ dismiss }) => Option.map(dismiss, (button) => button.text),
					}),
				).toEqual(Option.some("Keep it On"))
			}).pipe(Effect.provide(ReaderTest)),
		)
	},
)
