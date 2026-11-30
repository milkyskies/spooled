export class ListingNotReady extends Error {
	override readonly name = "ListingNotReady"

	constructor(readonly reasons: ReadonlyArray<string>) {
		super("The listing cannot go live")
	}
}
