const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const schema = require('../direct-tools.json');
const { OdileDirect } = require('../dist/nodes/OdileDirect/OdileDirect.node.js');
const { NodeOperationError } = require('n8n-workflow');

function context(operation, values = {}, response = { result: { structuredContent: { ok: true } } }, key = '') {
  const calls = [];
  const request = async (...args) => { calls.push(args); return typeof response === 'string' ? response : JSON.stringify(response); };
  return { calls, getInputData: () => [{}], getNodeParameter: (name) => name === 'operation' ? operation : values[name] ?? '',
    getCredentials: async () => ({ apiKey: key }), getNode: () => ({ name: 'Odile Direct', type: 'odileDirect', typeVersion: 1, position: [0, 0], id: 'test', ...(key ? { credentials: { odileDirectApi: { id: 'test', name: 'test' } } } : {}) }),
    continueOnFail: () => false, helpers: { httpRequest: request, httpRequestWithAuthentication: request } };
}

for (const [name, tool] of Object.entries(schema)) {
  test(`${name} sends its schema fields`, async () => {
    const values = {}, expected = {};
    for (const [field, def] of Object.entries(tool.inputSchema.properties)) {
      const value = def.enum?.[0] ?? (def.type === 'boolean' ? false : def.type === 'integer' || def.type === 'number' ? 123 : def.type === 'object' ? { sample: 'value' } : def.type === 'array' ? ['value'] : 'sample');
      values[field] = ['object', 'array'].includes(def.type) ? JSON.stringify(value) : value;
      expected[field] = value;
    }
    const ctx = context(name, values);
    const output = await new OdileDirect().execute.call(ctx);
    assert.deepEqual(ctx.calls[0][0].body, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: expected } });
    assert.deepEqual(output[0][0].json, { ok: true });
  });
}

test('omits empty optional values', async () => {
  const ctx = context('get_replies', { thread_id: 'th_1', thread_token: '' });
  await new OdileDirect().execute.call(ctx);
  assert.deepEqual(ctx.calls[0][0].body.params.arguments, { thread_id: 'th_1' });
});
test('does not add Authorization without a key', async () => {
  const ctx = context('get_m2m_network'); await new OdileDirect().execute.call(ctx);
  assert.equal(ctx.calls[0][0].headers.Authorization, undefined);
  assert.equal(ctx.calls[0][0].headers.accept, 'application/json, text/event-stream');
});
test('uses n8n authentication when a key is set', async () => {
  const ctx = context('get_m2m_network', {}, undefined, 'example'); await new OdileDirect().execute.call(ctx);
  assert.equal(ctx.calls[0][0], 'odileDirectApi');
  assert.equal(ctx.calls[0][1].method, 'POST');
  assert.equal(ctx.calls[0][1].sendCredentialsOnCrossOriginRedirect, false);
});
test('surfaces JSON-RPC error', async () => {
  const ctx = context('get_m2m_network', {}, { error: { code: -1, message: 'denied' } });
  await assert.rejects(() => new OdileDirect().execute.call(ctx), e => e instanceof NodeOperationError && e.message.includes('denied'));
});
test('surfaces MCP tool error', async () => {
  const ctx = context('get_m2m_network', {}, { result: { isError: true, content: [{ type: 'text', text: 'failed' }] } });
  await assert.rejects(() => new OdileDirect().execute.call(ctx), e => e instanceof NodeOperationError && e.message.includes('failed'));
});
test('continue on fail returns error item', async () => {
  const ctx = context('get_m2m_network', {}, { error: { message: 'denied' } }); ctx.continueOnFail = () => true;
  assert.deepEqual((await new OdileDirect().execute.call(ctx))[0][0].json, { error: 'denied' });
});
test('structured content wins over text', async () => {
  const ctx = context('get_m2m_network', {}, { result: { structuredContent: { a: 1 }, content: [{type:'text',text:'bad'}] } });
  assert.deepEqual((await new OdileDirect().execute.call(ctx))[0][0].json, { a: 1 });
});
test('parses JSON text content', async () => {
  const ctx = context('get_m2m_network', {}, { result: { content: [{type:'text',text:'{"a":1}'}] } });
  assert.deepEqual((await new OdileDirect().execute.call(ctx))[0][0].json, { a: 1 });
});
test('handles SSE JSON-RPC response', async () => {
  const ctx = context('get_m2m_network', {}, 'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"structuredContent":{"sse":true}}}\n\n');
  assert.deepEqual((await new OdileDirect().execute.call(ctx))[0][0].json, { sse: true });
});
test('invalid JSON parameter surfaces error', async () => {
  const ctx = context('send_to_business', { biz:'x', skill:'book', data:'{' });
  await assert.rejects(() => new OdileDirect().execute.call(ctx), NodeOperationError);
});
test('processes each input item', async () => {
  const ctx = context('get_m2m_network'); ctx.getInputData = () => [{}, {}];
  assert.equal((await new OdileDirect().execute.call(ctx))[0].length, 2); assert.equal(ctx.calls.length, 2);
});
test('package node and credential paths exist after build', () => {
  const pkg = require('../package.json'); for (const path of [...pkg.n8n.nodes, ...pkg.n8n.credentials]) assert.ok(fs.existsSync(path), path);
  assert.ok(fs.existsSync('dist/nodes/OdileDirect/odile.svg')); assert.ok(fs.existsSync(pkg.main));
});
test('generated operations match the schema', () => {
  const before = fs.readFileSync('nodes/OdileDirect/operations.ts', 'utf8');
  execFileSync(process.execPath, ['scripts/gen-operations.mjs']);
  assert.equal(fs.readFileSync('nodes/OdileDirect/operations.ts', 'utf8'), before);
});
test('a JSON refusal (not_found) is returned as the item, not thrown', async () => {
  const refusal = { error: 'not_found', message: 'not on Direct yet', claim_url: 'https://odilelabs.com/direct/claim' };
  const ctx = context('find_business_agent', { number: '+15615550123' }, { result: { isError: true, content: [{ type: 'text', text: JSON.stringify(refusal) }] } });
  assert.deepEqual((await new OdileDirect().execute.call(ctx))[0][0].json, refusal);
});
