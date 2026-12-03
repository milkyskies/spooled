import { lookup } from "node:dns/promises"
import { request } from "node:https"
import { isIP, type LookupFunction } from "node:net"
import { Data, Effect, Option, Result } from "effect"
import { isPublicAddress } from "./public-address"

// How the server reaches a push service. Tests replace it to reach a service on this machine.
export type PushNetwork = {
	readonly resolve: (
		host: string,
	) => Promise<ReadonlyArray<{ readonly address: string; readonly family: number }>>
	readonly allows: (address: string) => boolean
	// None trusts the usual certificate authorities.
	readonly certificateAuthority: Option.Option<string>
	// None connects to the port of the address.
	readonly port: Option.Option<number>
}

export const internet: PushNetwork = {
	resolve: (host) => lookup(host, { all: true }),
	allows: isPublicAddress,
	certificateAuthority: Option.none(),
	port: Option.none(),
}

export class PrivateAddress extends Data.TaggedError("PrivateAddress")<object> {}

export class PushUnreachable extends Data.TaggedError("PushUnreachable")<object> {}

export type PushPost = {
	readonly url: URL
	readonly headers: Readonly<Record<string, string | number>>
	readonly body: Uint8Array
}

// Posts to an address a browser gave, and answers with the status. The address the name resolves to is checked as the connection is made, so it cannot change in between, and a redirect is never followed. A failure carries nothing of the request, because the address is a secret.
export const postToPush = ({ url, headers, body }: PushPost, network: PushNetwork) =>
	Effect.callback<number, PrivateAddress | PushUnreachable>((resume) => {
		const host = url.hostname.replace(/^\[|\]$/gu, "")
		const refuse = () => resume(Effect.fail(new PrivateAddress()))
		const fail = () => resume(Effect.fail(new PushUnreachable()))

		// A host written as an address is never looked up, so it is checked here.
		if (url.protocol !== "https:" || (isIP(host) !== 0 && !network.allows(host))) {
			refuse()

			return
		}

		let refused = false

		const checkedLookup: LookupFunction = (name, options, callback) => {
			network.resolve(name).then(
				(addresses) => {
					const [first] = addresses

					if (first === undefined) {
						callback(new Error("no address"), [])

						return
					}

					if (!addresses.every(({ address }) => network.allows(address))) {
						refused = true
						callback(new Error("private address"), [])

						return
					}

					if (options.all) {
						callback(null, [...addresses])

						return
					}

					callback(null, first.address, first.family)
				},
				(error) => callback(error, []),
			)
		}

		const sending = request(
			{
				host,
				port: Option.getOrElse(network.port, () => url.port || 443),
				path: `${url.pathname}${url.search}`,
				method: "POST",
				headers,
				lookup: checkedLookup,
				// A pooled connection would skip the lookup, and with it the check.
				agent: false,
				...Option.match(network.certificateAuthority, {
					onNone: () => ({}),
					onSome: (ca) => ({ ca }),
				}),
			},
			(response) => {
				resume(Effect.succeed(response.statusCode ?? 0))
				// Only the status matters, and a body that never ends must not hold the connection.
				response.destroy()
			},
		)

		sending.on("error", () => (refused ? refuse() : fail()))

		// Node throws from end when the socket is already gone.
		if (Result.isFailure(Result.try(() => sending.end(body)))) fail()

		return Effect.sync(() => sending.destroy())
	})
