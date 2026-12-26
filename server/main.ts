import { createApp } from './app.js';

const { app, services } = await createApp();

await app.listen({
  host: services.config.host,
  port: services.config.port,
});

console.log(
  `[baize] v2.0.0 listening on http://${services.config.host}:${services.config.port} (db: ${services.config.dbPath})`,
);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, async () => {
    await app.close();
    process.exit(0);
  });
}
