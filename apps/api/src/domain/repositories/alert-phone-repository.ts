import { Context, type Effect } from "effect"
import type { AlertPhoneId, PhoneSubscription } from "../models/alert-phone"
import type { DbError } from "./db-error"

export class AlertPhoneRepository extends Context.Service<
	AlertPhoneRepository,
	{
		// A phone already registered at this address keeps its id and takes the new keys and label.
		readonly save: (phone: PhoneSubscription) => Effect.Effect<PhoneSubscription, DbError>
		// Oldest registration first.
		readonly findAll: () => Effect.Effect<ReadonlyArray<PhoneSubscription>, DbError>
		readonly remove: (id: AlertPhoneId) => Effect.Effect<void, DbError>
	}
>()("AlertPhoneRepository") {}
