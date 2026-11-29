export class UnexpectedResponse extends Error {
	override readonly name = "UnexpectedResponse"

	constructor(operation: string, status: number, body: unknown) {
		super(`${operation} answered ${status}: ${JSON.stringify(body)}`)
	}
}
