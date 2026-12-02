import { Option } from "effect"
import type { LayerFeed } from "../models/layer-feed"

const sum = (values: ReadonlyArray<number>) => values.reduce((total, value) => total + value, 0)

const clamp = (share: number) => Math.min(Math.max(share, 0), 1)

// The share of one filament's feed that was done by the given layer, which counts in full because its filament is already pulled. None when the file feeds none of that filament.
export const feedShare = (feed: LayerFeed, filamentId: number, reachedLayer: number) =>
	Option.fromNullishOr(feed.filaments.find(({ id }) => id === filamentId)).pipe(
		Option.flatMap(({ feed: perLayer }) => {
			const whole = sum(perLayer)

			if (whole <= 0) return Option.none()

			return Option.some(clamp(sum(perLayer.slice(0, reachedLayer + 1)) / whole))
		}),
	)

// The share of the layers that were printed, for a plate whose feed is not known.
export const layerCountShare = (reachedLayer: number, totalLayers: number) =>
	totalLayers > 0 ? Option.some(clamp(reachedLayer / totalLayers)) : Option.none()
