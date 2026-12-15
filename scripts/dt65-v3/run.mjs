import { randomBytes } from 'node:crypto';
import {
  appendFile,
  mkdtemp,
  rm,
  mkdir,
  copyFile,
  symlink,
} from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { createServer } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const [, , output = 'dt65-result.json'] = process.argv;
const workspace = fileURLToPath(new URL('../../', import.meta.url));
const tempRoot = process.env.TMPDIR || workspace;
const id = randomBytes(6).toString('hex');
const databaseName = `dt65_pilot_${id}`;
const password = randomBytes(24).toString('hex');
const embedded = process.env.DT65_EMBEDDED_POSTGRES;
const { default: EmbeddedPostgres } = await import(
  embedded ? pathToFileURL(resolve(embedded)).href : 'embedded-postgres'
);

const portServer = createServer();
const port = await new Promise((resolvePort, reject) => {
  portServer.once('error', reject);
  portServer.listen(0, '127.0.0.1', () => {
    const { port: availablePort } = portServer.address();
    portServer.close((error) =>
      error ? reject(error) : resolvePort(availablePort),
    );
  });
});

const databaseDir = await mkdtemp(join(tempRoot, 'bb-dt65-'));
const sandbox = join(databaseDir, 'app');
const database = new EmbeddedPostgres({
  databaseDir,
  port,
  user: 'postgres',
  password,
  persistent: false,
  onLog: () => {},
  onError: console.error,
});
let started = false;
try {
  await database.initialise();
  await appendFile(
    join(databaseDir, 'postgresql.conf'),
    "\nlisten_addresses = '127.0.0.1'\nunix_socket_directories = ''\n",
  );
  await database.start();
  started = true;
  await database.createDatabase(databaseName);
  const generateSecret = () => randomBytes(24).toString('hex');
  const env = {
    ...process.env,
    TMPDIR: tempRoot,
    NODE_ENV: 'catalogue-import',
    STRAPI_TELEMETRY_DISABLED: 'true',
    DATABASE_URL: '',
    DATABASE_HOST: '127.0.0.1',
    HOST: '127.0.0.1',
    PORT: '0',
    DATABASE_NAME: databaseName,
    DATABASE_PORT: String(port),
    DATABASE_USERNAME: 'postgres',
    DATABASE_PASSWORD: password,
    DT65_TEST_OUTPUT: resolve(output),
    APP_KEYS: `${generateSecret()},${generateSecret()}`,
    ADMIN_JWT_SECRET: generateSecret(),
    API_TOKEN_SALT: generateSecret(),
    TRANSFER_TOKEN_SALT: generateSecret(),
    JWT_SECRET: generateSecret(),
    ENCRYPTION_KEY: generateSecret(),
  };
  await mkdir(join(sandbox, 'config'), { recursive: true });
  await mkdir(join(sandbox, 'public', 'uploads'), { recursive: true });
  await symlink(
    join(workspace, 'node_modules'),
    join(sandbox, 'node_modules'),
    'junction',
  );
  for (const file of [
    'package.json',
    'config/database.js',
    'config/server.js',
    'config/admin.js',
  ]) {
    await copyFile(join(workspace, file), join(sandbox, file));
  }
  const result = await promisify(execFile)(
    process.execPath,
    [join(workspace, 'scripts/dt65-v3/verify.js')],
    { cwd: sandbox, env },
  );
  console.log(result.stdout.trim());
} catch (error) {
  if (error.stdout) console.error(error.stdout);
  if (error.stderr) console.error(error.stderr);
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (started) await database.stop();
  await rm(databaseDir, { recursive: true, force: true });
}
