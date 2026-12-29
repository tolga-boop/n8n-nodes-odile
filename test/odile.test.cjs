const test = require('node:test');
const assert = require('node:assert/strict');
const { OdileDirect } = require('../dist/nodes/OdileDirect/OdileDirect.node.js');
const { OdileApi } = require('../dist/credentials/OdileApi.credentials.js');

// A canned response with an HTTP status; a plain object is a 200 with that body.
const http = (statusCode, body) => ({ __http: true, statusCode, body });

// A minimal IExecuteFunctions: parameters by name, every request recorded, one canned response per call. Like n8n, a
// 4xx/5xx throws before the node sees the body unless the request sets ignoreHttpStatusErrors, and returnFullResponse
// returns { statusCode, body }.
function context(values, responses = [{}], { continueOnFail = false } = {}) {
	const calls = [];
	const queue = [...responses];
	const respond = (credentialType, options) => {
		calls.push({ credentialType, options });
		const next = queue.length > 1 ? queue.shift() : queue[0];
		const statusCode = next && next.__http ? next.statusCode : 200;
		const body = next && next.__http ? next.body : next;
		if (statusCode >= 400 && !options.ignoreHttpStatusErrors) {
			throw Object.assign(new Error(`Request failed with status code ${statusCode}`), { httpCode: String(statusCode) });
		}
		return options.returnFullResponse ? { statusCode, body, headers: {} } : body;
	};
	return {
		calls,
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name, _i, fallback) => (name in values ? values[name] : fallback),
		getNode: () => ({ name: 'Odile', type: 'odileDirect', typeVersion: 1, position: [0, 0], id: 'test' }),
		continueOnFail: () => continueOnFail,
		helpers: {
			httpRequestWithAuthentication: async (credentialType, options) => respond(credentialType, options),
			httpRequest: async (options) => respond(null, options),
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

test('Look Up reads /a2a/v1/resolve with the number and returns listed and business_id', async () => {
	const card = 'https://api.odilelabs.com/a2a/v1/b/demo-club/agent-card.json';
	const ctx = context({ resource: 'business', operation: 'lookUp', number: '+15615550123' }, [{ agent_card: card, business: 'Demo Club' }]);
	const out = await run(ctx);
	assert.equal(ctx.calls[0].credentialType, 'odileApi');
	assert.equal(ctx.calls[0].options.method, 'GET');
	assert.equal(ctx.calls[0].options.url, 'https://api.odilelabs.com/a2a/v1/resolve');
	assert.deepEqual(ctx.calls[0].options.qs, { number: '+15615550123' });
	assert.deepEqual(out[0][0].json, { listed: true, business_id: 'demo-club', agent_card: card, business: 'Demo Club' });
});

test('Look Up on a number that is not on Direct returns listed false with the claim link instead of failing', async () => {
	const notListed = {
		error: 'not_found', message: 'This number is not on Odile Direct yet, so nothing can be sent to it here.',
		claim_url: 'https://odilelabs.com/direct/claim?number=%2B12025550143', ai_calls: 'not_stated',
		voice_fallback: { tool: 'call_business', available: false },
	};
	const ctx = context({ resource: 'business', operation: 'lookUp', number: '+12025550143' }, [http(404, notListed)]);
	const out = await run(ctx);
	assert.equal(ctx.calls[0].options.ignoreHttpStatusErrors, true);
	assert.equal(ctx.calls[0].options.returnFullResponse, true);
	assert.deepEqual(out[0][0].json, { listed: false, ...notListed });
});

test('a bad key still stops the item, or becomes an error item with Continue On Fail', async () => {
	const values = { resource: 'business', operation: 'lookUp', number: '+15615550123' };
	await assert.rejects(run(context(values, [http(401, { error: 'unauthorized' })])), (error) => error.httpCode === '401');
	const out = await run(context(values, [http(401, { error: 'unauthorized' })], { continueOnFail: true }));
	assert.ok(out[0][0].json.error);
});

test('account reads keep n8n\'s normal error handling', async () => {
	const ctx = context({ resource: 'account', operation: 'get' }, [{ email: 'owner@example.com' }]);
	await run(ctx);
	assert.equal(ctx.calls[0].options.ignoreHttpStatusErrors, undefined);
	assert.equal(ctx.calls[0].options.returnFullResponse, undefined);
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

const callValues = (overrides = {}) => ({
	resource: 'business', operation: 'callByPhone', number: '+15615550199', businessName: 'Corner Hardware',
	callerName: 'Sam Lee', callbackNumber: '+12025550123', need: 'Sam asks you to call back about a key cutting order.',
	purpose: 'message', consent: true, additionalFields: {}, ...overrides,
});
const working = { jsonrpc: '2.0', id: 1, result: { task: { id: 'dv_task', status: { state: 'TASK_STATE_WORKING' },
	artifacts: [{ parts: [{ data: { status_url: 'https://api.odilelabs.com/a2a/v1/voice/dv_0123456789abcdef01234567?t=secret' }, mediaType: 'application/json' }] }] } } };

test('Call by Phone sends call_business to the network endpoint with consent, purpose and the person', async () => {
	const ctx = context(callValues({ additionalFields: { maxSeconds: 180, messageId: 'call-1' } }), [http(202, working)]);
	const out = await run(ctx);
	const { options, credentialType } = ctx.calls[0];
	assert.equal(credentialType, 'odileApi');
	assert.equal(options.url, 'https://api.odilelabs.com/a2a/v1');
	assert.equal(options.body.method, 'SendMessage');
	assert.equal(options.body.params.message.messageId, 'call-1');
	assert.deepEqual(options.body.params.message.parts[0].data, {
		skill: 'call_business', number: '+15615550199', business_name: 'Corner Hardware', caller_name: 'Sam Lee',
		callback_number: '+12025550123', need: 'Sam asks you to call back about a key cutting order.', on_behalf_consent: true,
		purpose: 'message', max_seconds: 180,
	});
	assert.deepEqual(out[0][0].json, { task_id: 'dv_task', state: 'TASK_STATE_WORKING', completed: false,
		status_url: 'https://api.odilelabs.com/a2a/v1/voice/dv_0123456789abcdef01234567?t=secret' });
});

test('Call by Phone sends questions only when it asks questions', async () => {
	const questions = { question: [{ text: 'Are you open on Sunday?' }, { text: '' }, { text: 'Do you cut car keys?' }] };
	const ask = context(callValues({ purpose: 'information', questions }), [working]);
	await run(ask);
	assert.deepEqual(ask.calls[0].options.body.params.message.parts[0].data.questions, ['Are you open on Sunday?', 'Do you cut car keys?']);
	const message = context(callValues({ purpose: 'message', questions }), [working]);
	await run(message);
	assert.equal('questions' in message.calls[0].options.body.params.message.parts[0].data, false);
});

test('Call by Phone sends nothing unless the person asked for the call', async () => {
	const ctx = context(callValues({ consent: false }), [working]);
	await assert.rejects(run(ctx), /asked for/);
	assert.equal(ctx.calls.length, 0);
});

test('a refused call comes back as data with the reason', async () => {
	const refused = { jsonrpc: '2.0', id: 1, result: { task: { id: 'r1', status: { state: 'TASK_STATE_REJECTED' },
		artifacts: [{ parts: [{ data: { error: 'voice fallback is not switched on for this account', enable_url: 'https://odilelabs.com/developers#voice' }, mediaType: 'application/json' }] }] } } };
	const out = await run(context(callValues(), [http(403, refused)]));
	assert.deepEqual(out[0][0].json, { task_id: 'r1', state: 'TASK_STATE_REJECTED', completed: false,
		error: 'voice fallback is not switched on for this account', enable_url: 'https://odilelabs.com/developers#voice' });
});

test('Get Call Result reads the status URL without the API key and accepts only Odile call status URLs', async () => {
	const url = 'https://api.odilelabs.com/a2a/v1/voice/dv_0123456789abcdef01234567?t=secret';
	const ctx = context({ resource: 'business', operation: 'getCallResult', statusUrl: url }, [{ state: 'completed', reached: true, outcome: 'message_left', delivered_to: 'person' }]);
	const out = await run(ctx);
	assert.equal(ctx.calls[0].credentialType, null);
	assert.equal(ctx.calls[0].options.url, url);
	assert.equal(out[0][0].json.delivered_to, 'person');
	for (const bad of ['https://evil.example/a2a/v1/voice/dv_0123456789abcdef01234567?t=x', 'https://api.odilelabs.com/v1/account', 'http://api.odilelabs.com/a2a/v1/voice/dv_0123456789abcdef01234567?t=x']) {
		const other = context({ resource: 'business', operation: 'getCallResult', statusUrl: bad }, [{}]);
		await assert.rejects(run(other), /Status URL/);
		assert.equal(other.calls.length, 0);
	}
});

test('a task refused with HTTP 404 (business not on Direct) still comes back as data', async () => {
	const rejected = { jsonrpc: '2.0', id: 1, result: { task: { id: 't3', status: { state: 'TASK_STATE_REJECTED', message: { parts: [{ text: 'not_found' }] } },
		artifacts: [{ parts: [{ data: { error: 'not_found' }, mediaType: 'application/json' }] }] } } };
	const ctx = context({ resource: 'business', operation: 'checkAvailability', businessId: 'd', additionalFields: {} }, [http(404, rejected)]);
	const out = await run(ctx);
	assert.equal(ctx.calls[0].options.ignoreHttpStatusErrors, true);
	assert.deepEqual(out[0][0].json, { task_id: 't3', state: 'TASK_STATE_REJECTED', completed: false, message: 'not_found', error: 'not_found' });
});

test('a server error on a business call still stops the item', async () => {
	await assert.rejects(run(context({ resource: 'business', operation: 'checkAvailability', businessId: 'b1', additionalFields: {} }, [http(502, 'Bad gateway')])),
		(error) => error.httpCode === '502');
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

// n8n Creator Portal review of 23 Dec 2026: the README must open with what the node does. A paid third-party promotion
// (SplitFetch) in the lead section, or a tracking parameter anywhere, failed the review.
test('README opens with the node and carries no third-party promotion or tracking link', () => {
	const fs = require('node:fs');
	const path = require('node:path');
	const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
	assert.doesNotMatch(readme, /splitfetch/i);
	assert.doesNotMatch(readme, /[?&]pkg=/i);
	const lead = readme.split('\n').slice(0, 6).join('\n');
	assert.match(lead, /^# /m);
	assert.doesNotMatch(lead, /\$\d|credits|budget watch/i);
});

test('README trial uses one manual unauthenticated request to the isolated demo', () => {
	const fs = require('node:fs');
	const path = require('node:path');
	const doc = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
	const workflow = JSON.parse(doc.split('```json\n')[1].split('\n```')[0]);
	const [start, http, summary] = workflow.nodes;
	assert.deepEqual(workflow.nodes.map(n => n.type), [
		'n8n-nodes-base.manualTrigger', 'n8n-nodes-base.httpRequest', 'n8n-nodes-base.set',
	]);
	assert.deepEqual(workflow.connections, {
		[start.name]: { main: [[{ node: http.name, type: 'main', index: 0 }]] },
		[http.name]: { main: [[{ node: summary.name, type: 'main', index: 0 }]] },
	});
	assert.deepEqual(http.parameters, {
		method: 'POST',
		url: 'https://api.odilelabs.com/a2a/v1/quickstart',
		authentication: 'none',
		sendBody: true,
		contentType: 'raw',
		rawContentType: 'application/json',
		body: '{}',
		options: { timeout: 15000, redirect: { redirect: { followRedirects: false } } },
	});
	for (const node of workflow.nodes) {
		assert.equal(node.credentials, undefined);
		assert.equal(Boolean(node.retryOnFail), false);
	}
	assert.doesNotMatch(doc, /https?:[^\s)]*\?/i);
	assert.match(doc, /-d '\{\}' https:\/\/api\.odilelabs\.com\/a2a\/v1\/quickstart\n/);
});

test('README shows the verified node picker and the correct directory entry', () => {
	const readme = require('node:fs').readFileSync(require.resolve('../README.md'), 'utf8');
	assert.ok(readme.includes('https://n8n.io/integrations/odile/'));
	assert.ok(readme.includes('search for **Odile**'));
	assert.match(readme, /More from the community.+verified node.+Install/);
	assert.doesNotMatch(readme, /permits unverified packages|only accepts verified packages/i);
});
