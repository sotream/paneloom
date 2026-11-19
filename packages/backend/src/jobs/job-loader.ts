import type pg from "pg";
import { jobLoaded, type JobLoaded } from "../api/grants.js";
import { readDashboardRow, type DashboardRow } from "../api/store.js";

/** The scheduler's dashboard loader: its access check is the claim (design 8), not a person's level. Only files under `jobs/` may name it or `jobLoaded`. */
export const loadJobDashboard = async (db: pg.Pool, id: string): Promise<JobLoaded<DashboardRow>> => jobLoaded(await readDashboardRow(db, id));
