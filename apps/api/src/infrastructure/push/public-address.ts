import { BlockList, isIP } from "node:net"

// The IPv4 ranges that are private, local or reserved, so no push service lives in them.
const reservedV4 = new BlockList()

const reservedRanges: ReadonlyArray<readonly [string, number]> = [
	["0.0.0.0", 8],
	["10.0.0.0", 8],
	["100.64.0.0", 10],
	["127.0.0.0", 8],
	["169.254.0.0", 16],
	["172.16.0.0", 12],
	["192.0.0.0", 24],
	["192.0.2.0", 24],
	["192.88.99.0", 24],
	["192.168.0.0", 16],
	["198.18.0.0", 15],
	["198.51.100.0", 24],
	["203.0.113.0", 24],
	["224.0.0.0", 4],
	["240.0.0.0", 4],
]

for (const [network, prefix] of reservedRanges) reservedV4.addSubnet(network, prefix, "ipv4")

// IPv6 hosts on the public internet have addresses in this one range.
const globalV6 = new BlockList()

globalV6.addSubnet("2000::", 3, "ipv6")

// The parts of that range that are reserved or that wrap an IPv4 address.
const reservedV6 = new BlockList()

reservedV6.addSubnet("2001::", 32, "ipv6")
reservedV6.addSubnet("2001:db8::", 32, "ipv6")
reservedV6.addSubnet("2002::", 16, "ipv6")

export const isPublicAddress = (address: string): boolean => {
	const family = isIP(address)

	if (family === 4) return !reservedV4.check(address, "ipv4")

	return family === 6 && globalV6.check(address, "ipv6") && !reservedV6.check(address, "ipv6")
}
