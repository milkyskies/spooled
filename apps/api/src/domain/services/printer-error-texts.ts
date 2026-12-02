import { Context, Effect, Layer, Option } from "effect"

// Bambu's English sentence for a fault, by the hex key of PrinterFault. None when Bambu's table has no text for the code or cannot be reached, and then the code is shown alone.
export class PrinterErrorTexts extends Context.Service<
	PrinterErrorTexts,
	{
		// Answers from what is held and never waits, so a status read or a record is never held up. The first call starts the fetch.
		readonly peek: (key: string) => Effect.Effect<Option.Option<string>>
		// Like peek, but waits a moment for the first fetch. Meant for the rare moment an alert is written.
		readonly find: (key: string) => Effect.Effect<Option.Option<string>>
	}
>()("PrinterErrorTexts") {}

// Knows no sentence, so every code is shown as the code itself.
export const PrinterErrorTextsNone = Layer.succeed(PrinterErrorTexts, {
	peek: () => Effect.succeed(Option.none()),
	find: () => Effect.succeed(Option.none()),
})

export const printerErrorTextsOf = (texts: Readonly<Record<string, string>>) => {
	const answer = (key: string) => Effect.succeed(Option.fromNullishOr(texts[key]))

	return Layer.succeed(PrinterErrorTexts, { peek: answer, find: answer })
}
