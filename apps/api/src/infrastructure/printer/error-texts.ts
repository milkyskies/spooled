import { type Cause, Data, Deferred, Duration, Effect, Layer, Option, Ref, Schema } from "effect"
import { PrinterErrorTexts } from "../../domain/services/printer-error-texts"
import { PrinterConfig } from "../config"

const queryUrl = "https://e.bambulab.com/query.php"

const textsKept = Duration.hours(24)
// A fetch that failed is tried again after this long, so an outage at Bambu does not hide the sentences for a day.
const failureKept = Duration.minutes(10)
const fetchTimeout = Duration.seconds(5)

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

type Texts = ReadonlyMap<string, string>

type State = {
	// None until a fetch has succeeded. Texts that are held stay in use through an outage.
	readonly texts: Option.Option<Texts>
	readonly until: number
	readonly loading: Option.Option<Deferred.Deferred<void>>
}

// The model code is the first three characters of the serial number and never more, so the serial itself stays on this server. Bambu Studio sends the same code.
export const modelCodeOf = (serial: string) =>
	Option.some(serial.trim().slice(0, 3)).pipe(Option.filter((code) => code !== ""))

export const textsUrl = (modelCode: Option.Option<string>) =>
	Option.match(modelCode, {
		onNone: () => `${queryUrl}?lang=en`,
		onSome: (code) => `${queryUrl}?lang=en&d=${encodeURIComponent(code.slice(0, 3))}`,
	})

// One download holds every code's text, so a code is fetched once for all of them, and never per report. The download runs apart from the caller: a caller that asks while there are no texts yet waits at most waitFor, and then shows the code alone.
export const bambuErrorTexts = ({
	url,
	download,
	waitFor = Duration.seconds(1),
}: {
	readonly url: string
	readonly download: (url: string) => Effect.Effect<string, unknown>
	readonly waitFor?: Duration.Duration
}) =>
	Effect.gen(function* () {
		const state = yield* Ref.make<State>({
			texts: Option.none(),
			until: 0,
			loading: Option.none(),
		})

		const fetchTexts = Effect.gen(function* () {
			const fetched = yield* download(url).pipe(
				Effect.timeout(fetchTimeout),
				Effect.map(parseTexts),
				Effect.catch((error) =>
					Effect.logWarning("could not fetch the printer's error texts", error).pipe(
						Effect.as(Option.none<Texts>()),
					),
				),
			)
			const now = Date.now()
			const done = yield* Ref.modify(
				state,
				(current): [Option.Option<Deferred.Deferred<void>>, State] => [
					current.loading,
					{
						texts: Option.orElse(fetched, () => current.texts),
						until: now + Duration.toMillis(Option.isSome(fetched) ? textsKept : failureKept),
						loading: Option.none(),
					},
				],
			)

			if (Option.isSome(done)) yield* Deferred.succeed(done.value, undefined)
		})

		// Starts the one download that is due, unless one runs. Returns what to wait on.
		const startLoad = Effect.gen(function* () {
			const waiting = yield* Deferred.make<void>()
			const now = Date.now()
			const claimed = yield* Ref.modify(
				state,
				(current): [Option.Option<Deferred.Deferred<void>>, State] => {
					if (Option.isSome(current.loading)) return [current.loading, current]

					if (current.until > now) return [Option.none(), current]

					return [Option.some(waiting), { ...current, loading: Option.some(waiting) }]
				},
			)

			if (Option.isSome(claimed) && claimed.value === waiting) {
				yield* Effect.forkDetach(fetchTexts)
			}

			return claimed
		})

		const lookup = (key: string) =>
			Ref.get(state).pipe(
				Effect.map(({ texts }) =>
					Option.flatMapNullishOr(texts, (held) => held.get(key.toUpperCase())),
				),
			)

		return PrinterErrorTexts.of({
			peek: (key) => startLoad.pipe(Effect.andThen(lookup(key))),
			find: (key) =>
				Effect.gen(function* () {
					const loading = yield* startLoad
					const { texts } = yield* Ref.get(state)

					if (Option.isNone(texts) && Option.isSome(loading)) {
						yield* Deferred.await(loading.value).pipe(Effect.timeoutOption(waitFor))
					}

					return yield* lookup(key)
				}),
		})
	})

class TextsRefused extends Data.TaggedError("TextsRefused")<{ readonly status: number }> {}

const download = (url: string): Effect.Effect<string, Cause.UnknownError | TextsRefused> =>
	Effect.tryPromise((signal) => fetch(url, { signal })).pipe(
		Effect.flatMap(
			(response): Effect.Effect<string, Cause.UnknownError | TextsRefused> =>
				response.ok
					? Effect.tryPromise(() => response.text())
					: Effect.fail(new TextsRefused({ status: response.status })),
		),
	)

export const PrinterErrorTextsLive = Layer.effect(
	PrinterErrorTexts,
	Effect.gen(function* () {
		const connection = yield* PrinterConfig
		const modelCode = Option.flatMap(connection, ({ serial }) => modelCodeOf(serial))

		return yield* bambuErrorTexts({ url: textsUrl(modelCode), download })
	}),
)
