import { join } from "node:path"
import { DateTime, Effect, FileSystem, Layer, Option } from "effect"
import { studioBundleId } from "../application/use-case/open-device-page"
import type { FailureDetail } from "../domain/models/failure"
import { pickMainWindow, type StudioWindow } from "../domain/models/studio-window"
import { CuaDriver } from "../domain/services/cua-driver"
import { Evidence } from "../domain/services/evidence"
import { EvidenceConfig } from "./config"

// Enough to look back over a bad day without filling the disk.
export const keptFailures = 50

const safeName = (text: string) => text.replace(/[^\w.-]+/gu, "_").slice(0, 60)

const shownWindows = (windows: ReadonlyArray<StudioWindow>) => {
	const main = pickMainWindow(windows)
	const others = windows.filter(
		(window) =>
			window.is_on_screen &&
			window.layer === 0 &&
			window.title.trim() !== "" &&
			!Option.exists(main, (found) => found.window_id === window.window_id),
	)

	return [...Option.toArray(main), ...others]
}

export const folderEvidence = (folder: string) =>
	Effect.gen(function* () {
		const fs = yield* FileSystem.FileSystem
		const driver = yield* CuaDriver

		const prune = Effect.gen(function* () {
			const entries = (yield* fs.readDirectory(folder)).toSorted()
			const old = entries.slice(0, Math.max(0, entries.length - keptFailures))

			yield* Effect.forEach(old, (entry) => fs.remove(join(folder, entry), { recursive: true }))
		})

		const saveWindow = (pid: number, into: string, window: StudioWindow, first: boolean) =>
			Effect.gen(function* () {
				const name = first ? "main" : safeName(window.title)
				const screenshotPath = join(into, `${name}.png`)
				const treePath = join(into, `${name}.tree.md`)
				const shot = yield* driver.screenshot(window.window_id)

				yield* fs.writeFile(screenshotPath, shot.png)

				const tree = yield* driver.windowTree(pid, window.window_id)

				yield* fs.writeFileString(treePath, tree)

				const suffix = first ? "" : ` ${window.title}`

				return { [`screenshot${suffix}`]: screenshotPath, [`tree${suffix}`]: treePath }
			})

		const capture = (label: string) =>
			Effect.gen(function* () {
				const pid = yield* driver.findRunningApp(studioBundleId)

				if (Option.isNone(pid)) return { evidence: "Studio was not running, so nothing was saved" }

				const now = yield* DateTime.now
				const into = join(
					folder,
					`${DateTime.formatIso(now).replace(/:/gu, "-")}-${safeName(label)}`,
				)

				yield* fs.makeDirectory(into, { recursive: true })

				const windows = shownWindows(yield* driver.listWindows(pid.value))
				const saved = yield* Effect.forEach(windows, (window, index) =>
					saveWindow(pid.value, into, window, index === 0).pipe(
						Effect.catch((error) =>
							Effect.succeed({ [`missing ${window.title}`]: String(error.message) }),
						),
					),
				)

				yield* prune

				return Object.assign({ evidence: into }, ...saved) satisfies FailureDetail
			}).pipe(
				Effect.catch((error) =>
					Effect.succeed({ evidence: `could not be saved: ${String(error.message)}` }),
				),
			)

		return Evidence.of({ capture })
	})

export const FolderEvidenceLive = Layer.effect(
	Evidence,
	Effect.gen(function* () {
		const { evidencePath } = yield* EvidenceConfig

		return yield* folderEvidence(evidencePath)
	}),
)
