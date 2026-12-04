import { createApp } from "./app";
import { assertConfig, config } from "./config";
import { createPool, migrate } from "./db";
import { logger } from "./logger";
import { makeServices } from "./services";
import { seedExercises } from "./seed";

async function main() {
  assertConfig();
  const pool = createPool(config.databaseUrl);
  await migrate(pool);
  await seedExercises(pool);
  await makeServices(pool).auth.ensureAdmin(config.adminEmail, config.adminPassword);
  const server = createApp(pool).listen(config.port, () => logger.info({ port: config.port }, "FitTrack API listening"));
  const stop = () => server.close(() => process.exit(0));
  process.on("SIGTERM", stop); process.on("SIGINT", stop);
}
main().catch((err) => { logger.error({ err }, "failed to start"); process.exit(1); });
