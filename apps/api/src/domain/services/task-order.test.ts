import { describe, expect, it } from "@effect/vitest"
import { Option } from "effect"
import { TaskId } from "../models/task"
import { placeTask } from "./task-order"

const id = (digit: number) => TaskId.make(`01902d4e-7a1c-7c3f-bf2a-1e9d8c4a2b9${digit}`)

const order = [id(1), id(2), id(3)]

describe("placeTask", () => {
	it("puts a new task last, or directly before a named one", () => {
		expect(placeTask(order, id(4), Option.none())).toEqual([id(1), id(2), id(3), id(4)])
		expect(placeTask(order, id(4), Option.some(id(2)))).toEqual([id(1), id(4), id(2), id(3)])
	})

	it("moves a task forwards, backwards and last", () => {
		expect(placeTask(order, id(3), Option.some(id(1)))).toEqual([id(3), id(1), id(2)])
		expect(placeTask(order, id(1), Option.some(id(3)))).toEqual([id(2), id(1), id(3)])
		expect(placeTask(order, id(1), Option.none())).toEqual([id(2), id(3), id(1)])
	})

	it("leaves a task placed before itself where it is", () => {
		expect(placeTask(order, id(2), Option.some(id(2)))).toEqual(order)
	})
})
