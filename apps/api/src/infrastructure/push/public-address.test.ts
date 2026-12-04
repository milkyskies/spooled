import { describe, expect, it } from "@effect/vitest"
import { Schema } from "effect"
import { PushEndpoint } from "../../domain/models/alert-phone"
import { isPublicAddress } from "./public-address"

describe("isPublicAddress", () => {
	it.each(["8.8.8.8", "142.250.196.106", "2404:6800:4004:80a::200a", "2606:4700::1111"])(
		"allows %s",
		(address) => {
			expect(isPublicAddress(address)).toBe(true)
		},
	)

	it.each([
		"0.0.0.0",
		"10.0.0.5",
		"100.64.0.1",
		"127.0.0.1",
		"169.254.169.254",
		"172.16.0.1",
		"172.31.255.255",
		"192.168.1.20",
		"198.18.0.1",
		"224.0.0.1",
		"255.255.255.255",
		"::",
		"::1",
		"::ffff:127.0.0.1",
		"::ffff:8.8.8.8",
		"::ffff:10.0.0.5",
		"10.1",
		"0x7f.0.0.1",
		"64:ff9b::7f00:1",
		"2001:db8::1",
		"2001::1",
		"2002:7f00:1::1",
		"fc00::1",
		"fd12:3456::1",
		"fe80::1",
		"ff02::1",
		"not an address",
	])("refuses %s", (address) => {
		expect(isPublicAddress(address)).toBe(false)
	})
})

const isEndpoint = Schema.is(PushEndpoint)

describe("a push address", () => {
	it.each([
		"https://fcm.googleapis.com/fcm/send/abc:def",
		"https://updates.push.services.mozilla.com/wpush/v2/gAAA",
		"https://web.push.apple.com/QGg",
		"https://wns2-by3p.notify.windows.com/w/?token=BQY",
	])("takes %s", (address) => {
		expect(isEndpoint(address)).toBe(true)
	})

	it.each([
		"http://fcm.googleapis.com/fcm/send/abc",
		"ftp://fcm.googleapis.com/abc",
		"https://localhost/send",
		"https://printer/send",
		"https://printer.local/send",
		"https://nas.lan./send",
		"https://router.home.arpa/send",
		"https://api.internal/send",
		"https://127.0.0.1/send",
		"https://2130706433/send",
		"https://192.168.1.20/send",
		"https://[::1]/send",
		"https://fcm.googleapis.com:8443/send",
		"https://user:secret@fcm.googleapis.com/send",
		"not an address",
	])("refuses %s", (address) => {
		expect(isEndpoint(address)).toBe(false)
	})
})
