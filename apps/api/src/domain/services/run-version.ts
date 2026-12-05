import { Array as Arr, Option, Order } from "effect"
import type { PlateSlice } from "../models/plate-slice"
import type { PlateVersion, PlateVersionId } from "../models/plate-version"
import { RunVersion } from "../models/queue-entry"

const byNumber = Order.mapInput(Order.Number, (version: PlateVersion) => version.number)

// The version a run prints: the one it is pinned to, or else the newest with a slice.
export const runVersion = (
	versions: ReadonlyArray<PlateVersion>,
	pinned: Option.Option<PlateVersionId>,
): Option.Option<RunVersion> => {
	// A version with no slice has no file to print, so a run cannot follow it.
	const sliced = versions.filter((version) => version.slices.length > 0)

	if (!Arr.isArrayNonEmpty(sliced)) return Option.none()

	const newest = Arr.max(sliced, byNumber)
	const chosen = Option.getOrElse(
		Option.flatMap(pinned, (id) => Arr.findFirst(sliced, (version) => version.id === id)),
		() => newest,
	)

	return Option.map(
		Arr.head(chosen.slices),
		(slice) =>
			new RunVersion({
				versionId: chosen.id,
				number: chosen.number,
				newestNumber: newest.number,
				fileId: slice.fileId,
				fingerprint: slice.fingerprint,
				slicedAt: slice.slicedAt,
			}),
	)
}

// Only a STEP file is the model. Settings, presets and scripts change a slice without changing what is printed.
const isModelFile = (name: string) => name.toLowerCase().endsWith(".step")

// True when the last slice report names a model file changed since the newest slice. A run pinned to an older version prints that version's own file, so the change does not concern it.
export const modelChangedSinceSlice = (
	slice: Option.Option<PlateSlice>,
	version: Option.Option<RunVersion>,
) =>
	Option.exists(slice, (report) => !report.current && report.changed.some(isModelFile)) &&
	!Option.exists(version, (run) => run.number < run.newestNumber)
