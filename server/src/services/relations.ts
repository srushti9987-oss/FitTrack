import type { Db, Queryable } from "../db";
import { notFound } from "../errors";

/**
 * The single source of truth for "may trainer X see client Y?". Every trainer-facing query goes through this.
 * Failure is a 404 rather than 403 so ids of other people's clients cannot be probed.
 */
export const relationsService = (pool: Db) => {
  const isActive = async (db: Queryable, trainerId: number, clientId: number) =>
    ((await db.query("SELECT 1 FROM trainer_clients WHERE trainer_id = $1 AND client_id = $2 AND status = 'ACTIVE'", [trainerId, clientId])).rowCount ?? 0) > 0;
  return {
    isActive,
    async assertActive(trainerId: number, clientId: number, db: Queryable = pool) {
      if (!(await isActive(db, trainerId, clientId))) throw notFound("Client not found.");
    },
    async activeClientIds(trainerId: number, db: Queryable = pool): Promise<number[]> {
      return (await db.query("SELECT client_id FROM trainer_clients WHERE trainer_id = $1 AND status = 'ACTIVE'", [trainerId])).rows.map((r) => r.client_id as number);
    },
    async trainerIdsOf(clientId: number, db: Queryable = pool): Promise<number[]> {
      return (await db.query("SELECT trainer_id FROM trainer_clients WHERE client_id = $1 AND status = 'ACTIVE'", [clientId])).rows.map((r) => r.trainer_id as number);
    },
  };
};
export type Relations = ReturnType<typeof relationsService>;
