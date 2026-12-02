import { Duration, Effect, Layer, Option, Ref, Schema, Semaphore } from "effect"
import { PrinterErrorTexts } from "../../domain/services/printer-error-texts"
import { PrinterConfig } from "../config"

const queryUrl = "https://e.bambulab.com/query.php"

const textsKept = Duration.hours(24)
// A fetch that failed is tried again after this long, so an outage at Bambu does not hide the sentences for a day.
const failureKept = Duration.minutes(10)
const fetchTimeout = Duration.seconds(10)

const Entries = Schema.Array(Schema.Struct({ ecode: Schema.String, intro: Schema.String }))
const Table = Schema.Struct({
	data: Schema.Struct({
		device_hms: Schema.Struct({ en: Entries }),
		device_error: Schema.Struct({ en: Entries }),
	}),
})

// The printer's error numbers key the first table with 8 hex digits, and its health messages key the second with 16, so one map holds both.
export const parseTexts = (body: string): Option.Option<ReadonlyMap<string, string>> =>
	Schema.decodeUnknownOption(Schema.fromJsonString(Table))(body).pipe(
		Option.map(({ data }) => {
			const entries = [...data.device_error.en, ...data.device_hms.en]

			return new Map(
				entries
					.filter(({ intro }) => intro.trim() !== "")
					.map(({ ecode, intro }) => [ecode.toUpperCase(), intro.trim()] as const),
			)
		}),
	)

type Kept = { readonly texts: ReadonlyMap<string, string>; readonly until: number }

// The printer's model code, which is the first three characters of its serial number, selects the texts that fit this model. Bambu Studio sends the same code.
export const textsUrl = (modelCode: Option.Option<string>) =>
	Option.match(modelCode, {
		onNone: () => `${queryUrl}?lang=en`,
		onSome: (code) => `${queryUrl}?lang=en&d=${encodeURIComponent(code)}`,
	})

export const bambuErrorTexts = ({
	url,
	download,
}: {
	readonly url: string
	readonly download: (url: string) => Effect.Effect<string, unknown>
}) =>
	Effect.gen(function* () {
		const kept = yield* Ref.make<Option.Option<Kept>>(Option.none())
		const lock = yield* Semaphore.make(1)

		const load = Effect.gen(function* () {
			const now = Date.now()
			const current = yield* Ref.get(kept)

			if (Option.isSome(current) && current.value.until > now) return current.value.texts

			const fetched = yield* download(url).pipe(
				Effect.timeout(fetchTimeout),
				Effect.map(parseTexts),
				Effect.catch((error) =>
					Effect.logWarning("could not fetch the printer's error texts", error).pipe(
						Effect.as(Option.none<ReadonlyMap<string, string>>()),
					),
				),
			)
			const texts = Option.getOrElse(
				fetched,
				// Texts that are already held stay in use through an outage.
				() =>
					Option.match(current, {
						onNone: () => new Map<string, string>(),
						onSome: (c) => c.texts,
					}),
			)
			const keptFor = Option.isSome(fetched) ? textsKept : failureKept

			yield* Ref.set(kept, Option.some({ texts, until: now + Duration.toMillis(keptFor) }))

			return texts
		})

		return PrinterErrorTexts.of({
			find: (key) =>
				lock
					.withPermits(1)(load)
					.pipe(Effect.map((texts) => Option.fromNullishOr(texts.get(key.toUpperCase())))),
		})
	})

const download = (url: string) =>
	Effect.tryPromise(async (signal) => {
		const response = await fetch(url, { signal })

		if (!response.ok) throw new Error(`Bambu answered ${response.status}`)

		return response.text()
	})

export const PrinterErrorTextsLive = Layer.effect(
	PrinterErrorTexts,
	Effect.gen(function* () {
		const connection = yield* PrinterConfig
		const modelCode = Option.map(connection, ({ serial }) => serial.trim().slice(0, 3)).pipe(
			Option.filter((code) => code !== ""),
		)

		return yield* bambuErrorTexts({ url: textsUrl(modelCode), download })
	}),
)
