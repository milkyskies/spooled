import { Context } from "effect"

// What differs between Studio on macOS and on Linux that the use cases must know. Studio 2.9.2 on Linux leaves "Print plate" out of AT-SPI, so that backend reads the print button from a screenshot of the main window.
export class StudioBackend extends Context.Service<
	StudioBackend,
	{ readonly printButton: "tree" | "screen" }
>()("StudioBackend") {}
