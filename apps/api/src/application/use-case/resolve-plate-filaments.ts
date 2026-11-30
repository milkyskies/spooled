import { Effect } from "effect"
import { getFilamentByKey } from "./get-filament-by-key"
import type { PlateFilamentLine } from "./plate-inputs"

export const resolvePlateFilaments = (lines: ReadonlyArray<PlateFilamentLine>) =>
	Effect.forEach(lines, ({ filamentKey, ...used }) =>
		getFilamentByKey(filamentKey).pipe(
			Effect.map((filament) => ({ filamentId: filament.id, ...used })),
		),
	).pipe(Effect.withSpan("resolvePlateFilaments"))
