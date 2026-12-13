const test = require('node:test');
const assert = require('node:assert/strict');
const { OdileDirect } = require('../dist/nodes/OdileDirect/OdileDirect.node.js');
const { OdileApi } = require('../dist/credentials/OdileApi.credentials.js');

// A minimal IExecuteFunctions: parameters by name, every request recorded, one canned response per call.
function context(values, responses = [{}], { continueOnFail = false } = {}) {
	const calls = [];
	const queue = [...responses];
	return {
		calls,
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name, _i, fallback) => (name in values ? values[name] : fallback),
		getNode: () => ({ name: 'Odile', type: 'odileDirect', typeVersion: 1, position: [0, 0], id: 'test' }),
		continueOnFail: () => continueOnFail,
		helpers: {
			httpRequestWithAuthentication: async (credentialType, options) => {
				calls.push({ credentialType, options });
				return queue.length > 1 ? queue.shift() : queue[0];
			},
		},
	};
}

const run = (ctx) => new OdileDirect().execute.call(ctx);
const completed = (data) => ({
	jsonrpc: '2.0', id: 1,
	result: { task: { id: 'task_1', status: { state: 'TASK_STATE_COMPLETED' }, artifacts: [{ parts: [{ data, mediaType: 'application/json' }] }] } },
});

test('credential sends the key as a Bearer token and tests it on /v1/account', () => {
	const cred = new OdileApi();
	assert.equal(cred.name, 'odileApi');
	assert.equal(cred.authenticate.properties.headers.Authorization, '=Bearer {{$credentials.apiKey}}');
	assert.equal(cred.test.request.baseURL + cred.test.request.url, 'https://api.odilelabs.com/v1/account');
});

test('node is usable as an AI tool and requires the Odile credential', () => {
	const d = new OdileDirect().description;
	assert.equal(d.usableAsTool, true);
	assert.deepEqual(d.credentials, [{ name: 'odileApi', required: true }]);
	assert.deepEqual(d.icon, { light: 'file:odile.svg', dark: 'file:odile.dark.svg' });
});

test('Look Up reads /a2a/v1/resolve with the number', async () => {
	const ctx = context({ resource: 'business', operation: 'lookUp', number: '+15615550123' }, [{ biz: 'demo-club', name: 'Demo Club' }]);
	const out = await run(ctx);
	assert.equal(ctx.calls[0].credentialType, 'odileApi');
	assert.equal(ctx.calls[0].options.method, 'GET');
	assert.equal(ctx.calls[0].options.url, 'https://api.odilelabs.com/a2a/v1/resolve');
	assert.deepEqual(ctx.calls[0].options.qs, { number: '+15615550123' });
	assert.deepEqual(out[0][0].json, { biz: 'demo-club', name: 'Demo Club' });
});

test('Leave Message sends an A2A SendMessage with the take_message fields and merges the result', async () => {
	const ctx = context({
		resource: 'business', operation: 'leaveMessage', businessId: 'demo club', callerName: 'Sam',
		callbackNumber: '+12025550123', need: 'Please call me about a repair. Sent by an automated assistant.',
		additionalFields: { urgency: 'high', messageId: 'msg-1' },
	}, [completed({ delivered: true, thread_token: 'tok' })]);
	const out = await run(ctx);
	const { options } = ctx.calls[0];
	assert.equal(options.method, 'POST');
	assert.equal(options.url, 'https://api.odilelabs.com/a2a/v1/b/demo%20club');
	assert.equal(options.body.method, 'SendMessage');
	assert.equal(options.body.params.message.messageId, 'msg-1');
	assert.equal(options.body.params.message.role, 'ROLE_USER');
	assert.deepEqual(options.body.params.message.parts, [{
		data: { skill: 'take_message', caller_name: 'Sam', callback_number: '+12025550123', need: 'Please call me about a repair. Sent by an automated assistant.', urgency: 'high' },
		mediaType: 'application/json',
	}]);
	assert.deepEqual(out[0][0].json, { task_id: 'task_1', state: 'TASK_STATE_COMPLETED', completed: true, delivered: true, thread_token: 'tok' });
});

test('Check Availability sends only service and date, and a generated message ID', async () => {
	const ctx = context({ resource: 'business', operation: 'checkAvailability', businessId: 'b1', additionalFields: { date: '2026-12-31' } }, [completed({ slots: [] })]);
	await run(ctx);
	const message = ctx.calls[0].options.body.params.message;
	assert.deepEqual(message.parts[0].data, { skill: 'check_availability', date: '2026-12-31' });
	assert.match(message.messageId, /^[0-9a-f-]{36}$/);
});

test('Book First Available Slot sends 1-5 options and the fallback', async () => {
	const ctx = context({
		resource: 'business', operation: 'bookFirstAvailable', businessId: 'b1', callerName: 'Sam', callbackNumber: '+12025550123', need: 'Haircut',
		windows: { window: [{ date: '2026-12-30', after: '10:00', before: '', service: '' }, { date: '2026-12-31', after: '', before: '14:00', service: 'Cut' }] },
		fallback: 'take_message', additionalFields: {},
	}, [completed({ booked: true })]);
	await run(ctx);
	const data = ctx.calls[0].options.body.params.message.parts[0].data;
	assert.deepEqual(data.options, [{ date: '2026-12-30', after: '10:00' }, { date: '2026-12-31', before: '14:00', service: 'Cut' }]);
	assert.equal(data.fallback, 'take_message');
	assert.equal(data.skill, 'book_first_available');
});

test('Cancel Booking sends booking_id, cancel_token and reason', async () => {
	const ctx = context({ resource: 'business', operation: 'cancelBooking', businessId: 'b1', bookingId: 'bk_12345', cancelToken: 'abc123', additionalFields: { reason: 'Plans changed' } }, [completed({ cancelled: true })]);
	await run(ctx);
	assert.deepEqual(ctx.calls[0].options.body.params.message.parts[0].data, { skill: 'cancel_booking', booking_id: 'bk_12345', cancel_token: 'abc123', reason: 'Plans changed' });
});

test('a refused task comes back as data a workflow can branch on', async () => {
	const refused = { jsonrpc: '2.0', id: 1, result: { task: { id: 't2', status: { state: 'TASK_STATE_REJECTED', message: { parts: [{ text: 'Allowance used' }] } }, artifacts: [{ parts: [{ data: { error: 'allowance_exhausted' } }] }] } } };
	const ctx = context({ resource: 'business', operation: 'checkAvailability', businessId: 'b1', additionalFields: {} }, [refused]);
	const out = await run(ctx);
	assert.deepEqual(out[0][0].json, { task_id: 't2', state: 'TASK_STATE_REJECTED', completed: false, message: 'Allowance used', error: 'allowance_exhausted' });
});

test('a JSON-RPC error stops the item, or becomes an error item with Continue On Fail', async () => {
	const failing = { jsonrpc: '2.0', id: 1, error: { code: -32602, message: 'Unknown skill field.' } };
	await assert.rejects(run(context({ resource: 'business', operation: 'checkAvailability', businessId: 'b1', additionalFields: {} }, [failing])));
	const out = await run(context({ resource: 'business', operation: 'checkAvailability', businessId: 'b1', additionalFields: {} }, [failing], { continueOnFail: true }));
	assert.ok(out[0][0].json.error);
});

test('Get Replies sends GetTask with the thread ID and token, and lists the history', async () => {
	const response = { jsonrpc: '2.0', id: 1, result: { task: { id: 'th_1', status: { state: 'TASK_STATE_INPUT_REQUIRED' }, history: [
		{ role: 'ROLE_USER', parts: [{ text: 'Can you come Friday?' }] }, { role: 'ROLE_AGENT', parts: [{ text: 'Yes, 10am works.' }] }] } } };
	const ctx = context({ resource: 'conversation', operation: 'getReplies', businessId: 'b1', threadId: 'th_1', conversationOptions: { threadToken: 'secret' } }, [response]);
	const out = await run(ctx);
	assert.equal(ctx.calls[0].options.body.method, 'GetTask');
	assert.deepEqual(ctx.calls[0].options.body.params, { id: 'th_1', thread_token: 'secret' });
	assert.deepEqual(out[0][0].json.messages, [{ from: 'you', text: 'Can you come Friday?' }, { from: 'business', text: 'Yes, 10am works.' }]);
});

test('Reply sends the text in the open thread', async () => {
	const ctx = context({ resource: 'conversation', operation: 'reply', businessId: 'b1', threadId: 'th_1', text: 'Thanks, see you Friday.', conversationOptions: {} }, [completed({ sent: true })]);
	await run(ctx);
	const message = ctx.calls[0].options.body.params.message;
	assert.equal(message.taskId, 'th_1');
	assert.deepEqual(message.parts, [{ text: 'Thanks, see you Friday.' }]);
});

test('answering-line calls and messages page with limit and before, one item each', async () => {
	const ctx = context({ resource: 'line', operation: 'getMessages', lineId: 'ln 1', limit: 25, lineOptions: { before: '2026-12-01T00:00:00Z' } },
		[{ items: [{ id: 'm1' }, { id: 'm2' }], next_before: null }]);
	const out = await run(ctx);
	assert.equal(ctx.calls[0].options.url, 'https://api.odilelabs.com/v1/lines/ln%201/messages');
	assert.deepEqual(ctx.calls[0].options.qs, { limit: 25, before: '2026-12-01T00:00:00Z' });
	assert.deepEqual(out[0].map((item) => item.json.id), ['m1', 'm2']);
});

test('account and Direct usage read their own endpoints', async () => {
	const a = context({ resource: 'account', operation: 'get' }, [{ email: 'owner@example.com' }]);
	await run(a);
	assert.equal(a.calls[0].options.url, 'https://api.odilelabs.com/v1/account');
	const u = context({ resource: 'account', operation: 'getDirectUsage' }, [{ free_tasks_left: 50 }]);
	await run(u);
	assert.equal(u.calls[0].options.url, 'https://api.odilelabs.com/a2a/v1/usage');
});
