import 'dotenv/config';
import { createApp } from './app.js';

const port = Number.parseInt(process.env.PORT || '3000', 10);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port');
}

const app = createApp();
const server = app.listen(port, '127.0.0.1', () => {
  console.log(`Protected API listening on http://127.0.0.1:${port}`);
});

function shutdown(signal) {
  console.log(`${signal} received; closing API server`);
  server.close((error) => {
    if (error) {
      console.error('Failed to close API server cleanly');
      process.exitCode = 1;
    }
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
