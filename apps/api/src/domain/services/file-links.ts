import { Context, Effect, Layer } from "effect"

// Links that let the Studio driver fetch a kept sliced file, or a preset bundle spooled built, without an API key. A link works for a short time only.
export class FileLinks extends Context.Service<
	FileLinks,
	{
		// False when spooled does not know the address the driver reaches it at.
		readonly setUp: boolean
		// The link ends in the plate's name, so Studio and the printer show that name for the print.
		readonly sign: (slicedFileId: string, plateName?: string) => Effect.Effect<string>
		readonly verify: (link: {
			readonly slicedFileId: string
			readonly expires: number
			readonly signature: string
		}) => Effect.Effect<boolean>
		readonly signPresetBundle: (bundleId: string) => Effect.Effect<string>
		readonly verifyPresetBundle: (link: {
			readonly bundleId: string
			readonly expires: number
			readonly signature: string
		}) => Effect.Effect<boolean>
	}
>()("FileLinks") {}

export const FileLinksOff = Layer.succeed(FileLinks, {
	setUp: false,
	sign: () => Effect.die("file links are not set up"),
	verify: () => Effect.succeed(false),
	signPresetBundle: () => Effect.die("file links are not set up"),
	verifyPresetBundle: () => Effect.succeed(false),
})
