import { describe, expect, it } from "vitest"
import { thisPhone } from "@/features/alerts/this-phone"
import { AlertPhone } from "@/models/alert"

const phone = new AlertPhone({ id: "a", label: "Android phone, Chrome", createdAt: new Date(0) })

describe("thisPhone", () => {
	it("is unregistered when the browser remembers no id", () => {
		expect(thisPhone(undefined, [phone])).toEqual({ kind: "unregistered" })
	})

	it("is registered when the server still lists the remembered id", () => {
		expect(thisPhone("a", [phone])).toEqual({ kind: "registered", phone })
	})

	it("is lost when the server dropped the remembered id", () => {
		expect(thisPhone("a", [])).toEqual({ kind: "lost" })
	})
})
