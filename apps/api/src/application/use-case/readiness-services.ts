import type { BedRepository } from "../../domain/repositories/bed-repository"
import type { FilamentRepository } from "../../domain/repositories/filament-repository"
import type { FittedRepository } from "../../domain/repositories/fitted-repository"
import type { NozzleRepository } from "../../domain/repositories/nozzle-repository"
import type { PrinterSlotRepository } from "../../domain/repositories/printer-slot-repository"
import type { SpoolRepository } from "../../domain/repositories/spool-repository"
import type { TaskRepository } from "../../domain/repositories/task-repository"

// What reading whether a plate is ready needs.
export type ReadinessServices =
	| FilamentRepository
	| FittedRepository
	| NozzleRepository
	| BedRepository
	| SpoolRepository
	| PrinterSlotRepository
	| TaskRepository
