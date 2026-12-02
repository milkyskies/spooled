import { Context, type Effect, type Option } from "effect"
import type { Alert, AlertSubject } from "../models/alert"
import type { AlertId } from "../models/alert-id"
import type { DbError } from "./db-error"

export class AlertRepository extends Context.Service<
	AlertRepository,
	{
		// Writes nothing when an open alert already holds the key.
		readonly insert: (alert: Alert) => Effect.Effect<void, DbError>
		readonly findOpen: (key: string) => Effect.Effect<Option.Option<Alert>, DbError>
		// The alerts due by now, oldest first.
		readonly findDue: (now: Date) => Effect.Effect<ReadonlyArray<Alert>, DbError>
		// Oldest first.
		readonly findHeld: () => Effect.Effect<ReadonlyArray<Alert>, DbError>
		// Newest first.
		readonly findLatest: (limit: number) => Effect.Effect<ReadonlyArray<Alert>, DbError>
		readonly findByIds: (
			ids: ReadonlyArray<AlertId>,
		) => Effect.Effect<ReadonlyArray<Alert>, DbError>
		// Replaces what the alert says. An alert still waiting also becomes due at readyAt.
		readonly saveSubject: (
			id: AlertId,
			subject: AlertSubject,
			readyAt: Date,
		) => Effect.Effect<void, DbError>
		// Stores where the sending stands, with the moment the sender is next needed.
		readonly saveDelivery: (
			alert: Pick<Alert, "id" | "delivery" | "dueAt">,
		) => Effect.Effect<void, DbError>
		// Frees the key of every open alert whose key starts with the prefix, except the one key given. The alerts stay in the list and are still sent.
		readonly close: (prefix: string, except: Option.Option<string>) => Effect.Effect<void, DbError>
	}
>()("AlertRepository") {}
