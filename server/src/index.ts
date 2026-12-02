import { buildServer } from './app.js';
import { loadConfig } from './config.js';

const config = loadConfig();
const { app, db } = await buildServer(config);

const stop = async (signal: string): Promise<void> => {
  app.log.info({ signal }, 'closing');
  await app.close();
  db.close();
  process.exit(0);
};

process.on('SIGINT', () => void stop('SIGINT'));
process.on('SIGTERM', () => void stop('SIGTERM'));

try {
  await app.listen({ host: config.host, port: config.port });
} catch (error) {
  app.log.error(error, 'server failed to start');
  db.close();
  process.exit(1);
}

const shownHost = config.host === '0.0.0.0' ? 'localhost' : config.host;
app.log.info({ host: config.host, port: config.port, dbPath: config.dbPath }, 'server listening');
// Printed plainly so it is obvious on the terminal what to open from a phone.
console.log(`  ↪  http://${shownHost}:${config.port}`);
console.log(`  ↳  data: ${config.dbPath}`);
console.log(
  config.clientDir
    ? `  ↳  client: ${config.clientDir}`
    : '  ↳  client build not found — run `npm run build`, or use `npm run dev` for the Vite server',
);
if (config.host !== '127.0.0.1') {
  console.log('  ⚠  HOST is not loopback: the app has no login, so anyone on this network can read and write it.');
}
