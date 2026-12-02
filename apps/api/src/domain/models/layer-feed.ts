// How much filament each layer of a sliced plate pushes, for each filament. Index 0 holds what is fed before the first layer, and index n holds layer n.
export type LayerFeed = {
	readonly totalLayers: number
	readonly filaments: ReadonlyArray<{
		readonly id: number
		readonly feed: ReadonlyArray<number>
	}>
}
