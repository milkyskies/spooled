import { Context, Effect, Layer, Option } from "effect"

// Bambu's English sentence for a fault, by the hex key of PrinterFault. None when Bambu's table has no text, or cannot be reached.
export class PrinterErrorTexts extends Context.Service<
	PrinterErrorTexts,
	{ readonly find: (key: string) => Effect.Effect<Option.Option<string>> }
>()("PrinterErrorTexts") {}

// Knows no sentence, so every code is shown as the code itself.
export const PrinterErrorTextsNone = Layer.succeed(PrinterErrorTexts, {
	find: () => Effect.succeed(Option.none()),
})

export const printerErrorTextsOf = (texts: Readonly<Record<string, string>>) =>
	Layer.succeed(PrinterErrorTexts, {
		find: (key) => Effect.succeed(Option.fromNullishOr(texts[key])),
	})
