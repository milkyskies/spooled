import { Schema } from "effect"
import { AlertId } from "./alert-id"
import { AlertPhone } from "./alert-phone"
import { AlertSettings } from "./alert-settings"

export const AlertStatus = Schema.Literals([
	"waiting",
	"held",
	"sending",
	"retrying",
	"delivered",
	"partlyDelivered",
	"notDelivered",
])
export type AlertStatus = typeof AlertStatus.Type

// One row of the alert list.
export class AlertEntry extends Schema.Class<AlertEntry>("AlertEntry")({
	id: AlertId,
	createdAt: Schema.Date,
	title: Schema.String,
	body: Schema.String,
	path: Schema.String,
	status: AlertStatus,
	// The status in words.
	note: Schema.String,
}) {}

export class AlertOverview extends Schema.Class<AlertOverview>("AlertOverview")({
	// What a browser needs to subscribe. Null when alerts are not set up.
	publicKey: Schema.OptionFromNullOr(Schema.String),
	settings: AlertSettings,
	phones: Schema.Array(AlertPhone),
	// Newest first.
	alerts: Schema.Array(AlertEntry),
}) {}
