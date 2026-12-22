const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {after, before, beforeEach, test} = require('node:test');

const configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'farm-requeue-test-'));
const configPath = path.join(configDir, 'farm-config.cjs');
fs.writeFileSync(
    configPath,
    "module.exports = {farmProvider: {name: 'test'}, urlTemplate: 'https://{hash}.farm.test', projects: {}};",
);
process.env.FARM_ENV_PATH = configPath;
process.env.FARM_DB_FILE_PATH = path.join(configDir, 'farm.db');

require('ts-node/register');

const {coreRegistry} = require('../src/server/components/core-plugin-registry/index.ts');
const {insertInstance} = require('../src/server/utils/db/index.ts');
const {knexInstance} = require('../src/server/utils/db/knex.ts');
const {requeueInterruptedBuilds} = require('../src/server/utils/instance/index.ts');

let stopBuilder;

const insert = (hash, status) =>
    insertInstance({
        hash,
        project: 'console',
        branch: hash,
        vcs: 'custom',
        instanceConfigName: '',
        status,
    });

const getStatuses = async () => {
    const rows = await knexInstance('instances').select('hash', 'status').orderBy('hash');
    return Object.fromEntries(rows.map(({hash, status}) => [hash, status]));
};

before(async () => {
    coreRegistry.farmProviders.setInstance('test', {stopBuilder: (hash) => stopBuilder(hash)});
    await knexInstance.migrate.latest();
});

beforeEach(async () => {
    stopBuilder = () => Promise.resolve();
    await knexInstance('instances').del();
});

after(async () => {
    await knexInstance.destroy();
    fs.rmSync(configDir, {recursive: true, force: true});
});

test('returns builds interrupted by a restart to the queue', async () => {
    await insert('interrupted', 'generating');
    await insert('waiting', 'queued');
    await insert('ready', 'generated');
    await insert('failed', 'errored');
    await insert('removing', 'deleting');
    const stoppedBuilders = [];
    stopBuilder = async (hash) => {
        stoppedBuilders.push(hash);
    };

    const requeued = await requeueInterruptedBuilds();

    assert.deepEqual(requeued, ['interrupted']);
    assert.deepEqual(stoppedBuilders, ['interrupted']);
    assert.deepEqual(await getStatuses(), {
        failed: 'errored',
        interrupted: 'queued',
        ready: 'generated',
        removing: 'deleting',
        waiting: 'queued',
    });
});

test('requeues builds even if their builders cannot be stopped', async () => {
    await insert('orphan', 'generating');
    await insert('next', 'generating');
    // not async: a provider may throw before returning a promise
    stopBuilder = (hash) => {
        if (hash === 'orphan') {
            throw new Error('cannot stop builder');
        }
        return Promise.resolve();
    };

    const requeued = await requeueInterruptedBuilds();

    assert.deepEqual(requeued.sort(), ['next', 'orphan']);
    assert.deepEqual(await getStatuses(), {next: 'queued', orphan: 'queued'});
});

test('keeps an instance that was deleted while its builder was stopping', async () => {
    await insert('deleted', 'generating');
    stopBuilder = (hash) => knexInstance('instances').where({hash}).update({status: 'deleting'});

    const requeued = await requeueInterruptedBuilds();

    assert.deepEqual(requeued, []);
    assert.deepEqual(await getStatuses(), {deleted: 'deleting'});
});
