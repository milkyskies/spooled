import ipaddr from "ipaddr.js"

// The IPv4 ranges that are private, local or reserved, so no push service lives in them.
const reservedV4 = [
	"0.0.0.0/8",
	"10.0.0.0/8",
	"100.64.0.0/10",
	"127.0.0.0/8",
	"169.254.0.0/16",
	"172.16.0.0/12",
	"192.0.0.0/24",
	"192.0.2.0/24",
	"192.88.99.0/24",
	"192.168.0.0/16",
	"198.18.0.0/15",
	"198.51.100.0/24",
	"203.0.113.0/24",
	"224.0.0.0/4",
	"240.0.0.0/4",
].map((range) => ipaddr.IPv4.parseCIDR(range))

// IPv6 hosts on the public internet have addresses in this one range.
const globalV6 = ipaddr.IPv6.parseCIDR("2000::/3")

// The parts of that range that are reserved or that wrap an IPv4 address.
const reservedV6 = ["2001::/32", "2001:db8::/32", "2002::/16"].map((range) =>
	ipaddr.IPv6.parseCIDR(range),
)

export const isPublicAddress = (address: string): boolean => {
	if (ipaddr.IPv4.isValidFourPartDecimal(address)) {
		const v4 = ipaddr.IPv4.parse(address)

		return !reservedV4.some((range) => v4.match(range))
	}

	if (!ipaddr.IPv6.isValid(address)) return false

	const v6 = ipaddr.IPv6.parse(address)

	return v6.match(globalV6) && !reservedV6.some((range) => v6.match(range))
}
