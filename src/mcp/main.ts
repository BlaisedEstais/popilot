/**
 * `pnpm mcp` (or `node <dépôt>/src/mcp/main.ts`): the MCP server of Boussole on stdio, for Claude
 * Desktop or an IDE. It reads the state of the app from the repository it belongs to (whatever
 * the directory it is started from), and never writes. stdout is the protocol's channel: nothing
 * else is printed there (messages go to stderr).
 */
import path from 'node:path';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createMcpServer } from '@popilot/api/mcp/server.ts';
import { loadToolIndex } from '@popilot/api/tools/index.ts';
import { loadDotEnv, readConfig } from '../node/env.ts';
import { JsonFileStore } from '../node/store.ts';
import { appVersion } from '../server/context.ts';

const root = path.resolve(import.meta.dirname, '../..');
loadDotEnv(root);
const config = readConfig(process.env, root);
const store = new JsonFileStore({
  runtimeDir: config.runtimeDir,
  demoDir: config.demoDir,
  fallbackDemoDir: config.fallbackDemoDir,
});
const version = appVersion(root);

const handle = serveStdio(() => createMcpServer(() => loadToolIndex(store), version));
console.error(`Boussole MCP ${version} : état lu dans ${config.runtimeDir} (lecture seule).`);

const stop = () => {
  void handle.close();
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
