import { describe, expect, it } from "@effect/vitest"
import { Effect, Exit, Fiber, Layer, Queue, Stream } from "effect"
import { TestClock } from "effect/testing"
import { CameraOff } from "../models/camera-errors"
import { Camera, CameraFeed, type FeedProblem, SharedCameraLive } from "./camera"

type FakeFeed = {
	readonly opened: () => number
	readonly closed: () => number
	readonly layer: Layer.Layer<CameraFeed>
}

const fakeFeed = (stream: Stream.Stream<Uint8Array, FeedProblem>): FakeFeed => {
	let opened = 0
	let closed = 0

	const open = Stream.suspend(() => {
		opened += 1

		return stream.pipe(Stream.ensuring(Effect.sync(() => (closed += 1))))
	})

	return {
		opened: () => opened,
		closed: () => closed,
		layer: Layer.succeed(CameraFeed, CameraFeed.of({ open })),
	}
}

const picture = (n: number) => new Uint8Array([0xff, 0xd8, n, 0xff, 0xd9])

const cameraOn = (feed: FakeFeed) => SharedCameraLive.pipe(Layer.provide(feed.layer))

describe("the shared camera", () => {
	it.effect("serves several viewers and a still from one connection", () =>
		Effect.gen(function* () {
			const pictures = yield* Queue.unbounded<Uint8Array>()
			const feed = fakeFeed(Stream.fromQueue(pictures))

			yield* Effect.gen(function* () {
				const camera = yield* Camera

				yield* Queue.offer(pictures, picture(1))

				const first = yield* camera.watch
				const second = yield* camera.watch
				const firstSees = yield* first.pipe(Stream.take(2), Stream.runCollect, Effect.forkChild)
				const secondSees = yield* second.pipe(Stream.take(2), Stream.runCollect, Effect.forkChild)

				yield* Effect.yieldNow
				yield* Queue.offer(pictures, picture(2))

				expect([...(yield* Fiber.join(firstSees))].map((frame) => frame.bytes[2])).toEqual([1, 2])
				expect([...(yield* Fiber.join(secondSees))].map((frame) => frame.bytes[2])).toEqual([1, 2])
				expect((yield* camera.still).bytes[2]).toBe(2)
				expect(feed.opened()).toBe(1)
			}).pipe(Effect.provide(cameraOn(feed)))
		}),
	)

	it.effect("closes the connection 5 seconds after the last viewer leaves", () =>
		Effect.gen(function* () {
			const feed = fakeFeed(Stream.make(picture(1)).pipe(Stream.concat(Stream.never)))

			yield* Effect.gen(function* () {
				const camera = yield* Camera

				yield* camera.still
				yield* TestClock.adjust("4 seconds")

				expect(feed.closed()).toBe(0)

				yield* camera.still

				expect(feed.opened()).toBe(1)

				yield* TestClock.adjust("5 seconds")

				expect(feed.closed()).toBe(1)
			}).pipe(Effect.provide(cameraOn(feed)))
		}),
	)

	it.effect(
		"calls the camera busy when the connection opens and sends no picture for 15 seconds",
		() =>
			Effect.gen(function* () {
				const feed = fakeFeed(Stream.never)

				yield* Effect.gen(function* () {
					const camera = yield* Camera
					const still = yield* Effect.forkChild(Effect.exit(camera.still))

					yield* TestClock.adjust("14 seconds")

					expect(still.pollUnsafe()).toBeUndefined()

					yield* TestClock.adjust("1 second")

					const exit = yield* Fiber.join(still)

					expect(Exit.isFailure(exit) && exit.cause.toString()).toContain("CameraBusy")

					yield* TestClock.adjust("1 minute")

					expect(feed.opened()).toBe(1)
				}).pipe(Effect.provide(cameraOn(feed)))
			}),
	)

	it.effect(
		"says the camera is off when the printer refuses, and tries again only when asked",
		() =>
			Effect.gen(function* () {
				const feed = fakeFeed(Stream.fail(new CameraOff()))

				yield* Effect.gen(function* () {
					const camera = yield* Camera

					const watched = yield* Effect.flip(camera.watch)

					expect(watched._tag).toBe("CameraOff")

					yield* TestClock.adjust("1 minute")

					expect(feed.opened()).toBe(1)

					const asked = yield* Effect.flip(camera.still)

					expect(asked._tag).toBe("CameraOff")
					expect(feed.opened()).toBe(2)
				}).pipe(Effect.provide(cameraOn(feed)))
			}),
	)

	it.effect("ends every live viewer when pictures stop for 15 seconds", () =>
		Effect.gen(function* () {
			const feed = fakeFeed(Stream.make(picture(1)).pipe(Stream.concat(Stream.never)))

			yield* Effect.gen(function* () {
				const camera = yield* Camera
				const video = yield* camera.watch
				const watching = yield* Effect.forkChild(Effect.flip(Stream.runDrain(video)))

				yield* TestClock.adjust("15 seconds")

				const problem = yield* Fiber.join(watching)

				expect(problem._tag).toBe("CameraLost")
			}).pipe(Effect.provide(cameraOn(feed)))
		}),
	)
})
