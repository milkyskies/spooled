import { maxSlicedFileBytes } from "../../domain/models/sliced-file"

// The Postgres client refuses any message over 16 MiB by default, and one row is one message. So a sliced file over 16 MiB could be stored but not read back. The limit leaves room for the largest sliced file, even sent as hex text at two characters for each byte.
export const maxPgMessageBytes = 2 * maxSlicedFileBytes + 16 * 1024 * 1024
