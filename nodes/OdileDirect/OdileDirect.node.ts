import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeProperties,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';

const BASE_URL = 'https://api.odilelabs.com';

const person = (operations: string[]): INodeProperties[] => [
	{
		displayName: 'Caller Name',
		name: 'callerName',
		type: 'string',
		required: true,
		default: '',
		description: 'Name of the person the request is for',
		displayOptions: { show: { resource: ['business'], operation: operations } },
	},
	{
		displayName: 'Callback Number',
		name: 'callbackNumber',
		type: 'string',
		required: true,
		default: '',
		placeholder: '+15615550123',
		description: "That person's own phone number in E.164 format, never the business's number",
		displayOptions: { show: { resource: ['business'], operation: operations } },
	},
	{
		displayName: 'Need',
		name: 'need',
		type: 'string',
		required: true,
		default: '',
		typeOptions: { rows: 3 },
		description: 'What they need, up to 500 characters. Say that an automated assistant sends it for them.',
		displayOptions: { show: { resource: ['business'], operation: operations } },
	},
];

const businessId = (resource: string, operations: string[]): INodeProperties => ({
	displayName: 'Business ID',
	name: 'businessId',
	type: 'string',
	required: true,
	default: '',
	description: 'The business_id that Look Up returns, for example demo-club',
	displayOptions: { show: { resource: [resource], operation: operations } },
});

export class OdileDirect implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Odile',
		name: 'odileDirect',
		icon: { light: 'file:odile.svg', dark: 'file:odile.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Reach a business by its phone number with Odile Direct and read your Odile answering lines',
		defaults: { name: 'Odile' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'odileApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Account', value: 'account' },
					{ name: 'Answering Line', value: 'line' },
					{ name: 'Business', value: 'business' },
					{ name: 'Conversation', value: 'conversation' },
				],
				default: 'business',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['account'] } },
				options: [
					{ name: 'Get', value: 'get', action: 'Get account details', description: 'Get your Odile account and balances' },
					{ name: 'Get Direct Usage', value: 'getDirectUsage', action: 'Get direct usage', description: 'Get free tasks left this month, credit balance and recent charges' },
				],
				default: 'get',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['line'] } },
				options: [
					{ name: 'Get', value: 'get', action: 'Get an answering line', description: 'Get one of your answering lines' },
					{ name: 'Get Calls', value: 'getCalls', action: 'Get calls of an answering line', description: 'Get calls answered by one of your lines, newest first' },
					{ name: 'Get Many', value: 'getAll', action: 'Get many answering lines', description: 'Get many answering lines' },
					{ name: 'Get Messages', value: 'getMessages', action: 'Get messages taken by an answering line', description: 'Get messages taken by one of your lines, newest first' },
				],
				default: 'getAll',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['business'] } },
				options: [
					{ name: 'Book First Available Slot', value: 'bookFirstAvailable', action: 'Book the first open time in preferred windows', description: 'Try up to five preferred windows in order and book the first open time' },
					{ name: 'Book Slot', value: 'bookSlot', action: 'Book an offered slot', description: 'Book one slot exactly as Check Availability returned it' },
					{ name: 'Call by Phone', value: 'callByPhone', action: 'Call a business by phone', description: 'An AI assistant phones a business line, including one not on Odile Direct, to leave a message or ask questions. Paid with credits.' },
					{ name: 'Cancel Booking', value: 'cancelBooking', action: 'Cancel a booking', description: 'Cancel a booking made through Odile Direct' },
					{ name: 'Check Availability', value: 'checkAvailability', action: 'Check open times', description: 'Read open booking times at a business. Sends nothing to the business.' },
					{ name: 'Get Call Result', value: 'getCallResult', action: 'Get the result of a phone call', description: 'Read how a Call by Phone went: reached, outcome, summary and length' },
					{ name: 'Leave Message', value: 'leaveMessage', action: 'Leave a business a message', description: 'Deliver a message to the business for a person' },
					{ name: 'Look Up', value: 'lookUp', action: 'Look up a business by phone number', description: 'Find a business on Odile Direct by its phone number. Returns listed and business_id, or listed false with a claim link.' },
				],
				default: 'lookUp',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['conversation'] } },
				options: [
					{ name: 'Get Replies', value: 'getReplies', action: 'Get replies from a business', description: 'Read the status and messages of a conversation' },
					{ name: 'Reply', value: 'reply', action: 'Reply to a business', description: 'Send a reply in an open conversation' },
				],
				default: 'getReplies',
			},

			// Account and answering lines
			{
				displayName: 'Line ID',
				name: 'lineId',
				type: 'string',
				required: true,
				default: '',
				description: 'The ID of one of your answering lines, from Get Many',
				displayOptions: { show: { resource: ['line'], operation: ['get', 'getCalls', 'getMessages'] } },
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 100 },
				default: 50,
				description: 'Max number of results to return',
				displayOptions: { show: { resource: ['line'], operation: ['getCalls', 'getMessages'] } },
			},
			{
				displayName: 'Options',
				name: 'lineOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { resource: ['line'], operation: ['getCalls', 'getMessages'] } },
				options: [
					{
						displayName: 'Before',
						name: 'before',
						type: 'string',
						default: '',
						description: 'Return only items older than this ISO timestamp, for paging',
					},
				],
			},

			// Business
			{
				displayName: 'Phone Number',
				name: 'number',
				type: 'string',
				required: true,
				default: '',
				placeholder: '+15615550123',
				description: 'The business phone number in E.164 format, as customers dial it',
				displayOptions: { show: { resource: ['business'], operation: ['callByPhone', 'lookUp'] } },
			},
			{
				displayName: 'Business Name',
				name: 'businessName',
				type: 'string',
				required: true,
				default: '',
				description: 'The business name the assistant uses on the call, up to 120 characters',
				displayOptions: { show: { resource: ['business'], operation: ['callByPhone'] } },
			},
			{
				displayName: 'Purpose',
				name: 'purpose',
				type: 'options',
				required: true,
				options: [
					{ name: 'Ask Questions', value: 'information', description: 'Ask up to five questions and return the answers' },
					{ name: 'Leave a Message', value: 'message', description: 'Give the message to whoever answers, or leave it on voicemail' },
				],
				default: 'message',
				displayOptions: { show: { resource: ['business'], operation: ['callByPhone'] } },
			},
			{
				displayName: 'Questions',
				name: 'questions',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true, maxAllowedFields: 5 },
				default: {},
				placeholder: 'Add Question',
				description: 'Up to five questions, each up to 200 characters',
				displayOptions: { show: { resource: ['business'], operation: ['callByPhone'], purpose: ['information'] } },
				options: [
					{
						displayName: 'Question',
						name: 'question',
						values: [{ displayName: 'Text', name: 'text', type: 'string', default: '', description: 'One question, up to 200 characters' }],
					},
				],
			},
			{
				displayName: 'The Person Asked for This Call',
				name: 'consent',
				type: 'boolean',
				required: true,
				default: false,
				description: 'Whether the person named below asked for this call. The assistant says it is an automated AI assistant calling for them.',
				displayOptions: { show: { resource: ['business'], operation: ['callByPhone'] } },
			},
			{
				displayName: 'Status URL',
				name: 'statusUrl',
				type: 'string',
				required: true,
				default: '',
				description: 'The status_url that Call by Phone returned. Keep it private.',
				displayOptions: { show: { resource: ['business'], operation: ['getCallResult'] } },
			},
			businessId('business', ['bookFirstAvailable', 'bookSlot', 'cancelBooking', 'checkAvailability', 'leaveMessage']),
			{
				displayName: 'Slot',
				name: 'slot',
				type: 'string',
				required: true,
				default: '',
				description: 'One signed slot exactly as Check Availability returned it',
				displayOptions: { show: { resource: ['business'], operation: ['bookSlot'] } },
			},
			{
				displayName: 'Windows',
				name: 'windows',
				type: 'fixedCollection',
				required: true,
				typeOptions: { multipleValues: true, maxAllowedFields: 5 },
				default: {},
				placeholder: 'Add Window',
				description: 'Up to five preferred windows, tried in order',
				displayOptions: { show: { resource: ['business'], operation: ['bookFirstAvailable'] } },
				options: [
					{
						displayName: 'Window',
						name: 'window',
						values: [
							{ displayName: 'After', name: 'after', type: 'string', default: '', placeholder: '09:00', description: "Earliest time as HH:MM in the business's time zone" },
							{ displayName: 'Before', name: 'before', type: 'string', default: '', placeholder: '17:00', description: "Latest time as HH:MM in the business's time zone" },
							{ displayName: 'Date', name: 'date', type: 'string', default: '', placeholder: '2026-12-31', description: 'Day as YYYY-MM-DD' },
							{ displayName: 'Service', name: 'service', type: 'string', default: '', description: 'A service the business lists' },
						],
					},
				],
			},
			...person(['bookFirstAvailable', 'bookSlot', 'callByPhone', 'leaveMessage']),
			{
				displayName: 'If Nothing Is Open',
				name: 'fallback',
				type: 'options',
				required: true,
				options: [
					{ name: 'Book Nothing', value: 'none' },
					{ name: 'Leave a Message Instead', value: 'take_message' },
				],
				default: 'none',
				displayOptions: { show: { resource: ['business'], operation: ['bookFirstAvailable'] } },
			},
			{
				displayName: 'Booking ID',
				name: 'bookingId',
				type: 'string',
				required: true,
				default: '',
				description: 'The booking ID from the booking result',
				displayOptions: { show: { resource: ['business'], operation: ['cancelBooking'] } },
			},
			{
				displayName: 'Cancel Token',
				name: 'cancelToken',
				type: 'string',
				typeOptions: { password: true },
				required: true,
				default: '',
				description: 'The cancel token from the booking result',
				displayOptions: { show: { resource: ['business'], operation: ['cancelBooking'] } },
			},
			{
				displayName: 'Additional Fields',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: { show: { resource: ['business'], operation: ['bookSlot', 'callByPhone', 'cancelBooking', 'checkAvailability', 'leaveMessage'] } },
				options: [
					{ displayName: 'Date', name: 'date', type: 'string', default: '', placeholder: '2026-12-31', description: "Day to check, as YYYY-MM-DD in the business's time zone (Check Availability)" },
					{ displayName: 'Max Seconds', name: 'maxSeconds', type: 'number', typeOptions: { minValue: 60, maxValue: 600 }, default: 120, description: 'Longest call to fund, 60 to 600 seconds (Call by Phone). A message call reserves 120 unless you set this.' },
					{ displayName: 'Message ID', name: 'messageId', type: 'string', default: '', description: 'Your ID for this request. Reuse it only to retry the same request; Odile returns the first result.' },
					{ displayName: 'On Behalf Of', name: 'onBehalfOf', type: 'string', default: '', description: 'A company or person the caller represents (Leave Message)' },
					{ displayName: 'Reason', name: 'reason', type: 'string', default: '', description: 'Why the booking is cancelled, up to 300 characters (Cancel Booking)' },
					{ displayName: 'Service', name: 'service', type: 'string', default: '', description: 'A service the business lists (Check Availability, Book Slot)' },
					{
						displayName: 'Urgency',
						name: 'urgency',
						type: 'options',
						options: [
							{ name: 'High', value: 'high' },
							{ name: 'Low', value: 'low' },
							{ name: 'Normal', value: 'normal' },
							{ name: 'Urgent', value: 'urgent' },
						],
						default: 'normal',
						description: 'How urgent the message is (Leave Message)',
					},
				],
			},

			// Conversation
			businessId('conversation', ['getReplies', 'reply']),
			{
				displayName: 'Thread ID',
				name: 'threadId',
				type: 'string',
				required: true,
				default: '',
				description: 'The task ID that Leave Message or a booking returned',
				displayOptions: { show: { resource: ['conversation'] } },
			},
			{
				displayName: 'Text',
				name: 'text',
				type: 'string',
				required: true,
				default: '',
				typeOptions: { rows: 3 },
				description: 'The reply to send to the business',
				displayOptions: { show: { resource: ['conversation'], operation: ['reply'] } },
			},
			{
				displayName: 'Options',
				name: 'conversationOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { resource: ['conversation'] } },
				options: [
					{ displayName: 'Thread Token', name: 'threadToken', type: 'string', typeOptions: { password: true }, default: '', description: 'The private thread token, needed only if this API key did not start the conversation' },
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const output: INodeExecutionData[] = [];

		// Odile answers some expected outcomes with a 4xx status and a JSON body that says what to do next: a number that is
		// not on Direct (404 with a claim link and the phone-call fallback) or a task the business refused (a JSON-RPC result
		// whose state is not completed). n8n throws on any 4xx before a node can read the body, so the requests that pass
		// `keep` take the full response and return the body as data when `keep` accepts it; any other failure (a bad key, a
		// server error) still stops the item.
		const call = async (
			method: IHttpRequestMethods,
			path: string,
			body?: IDataObject,
			qs?: IDataObject,
			keep?: (status: number, data: IDataObject) => boolean,
		) => {
			const options: IHttpRequestOptions = { method, url: `${BASE_URL}${path}`, json: true, timeout: 30000 };
			if (body) options.body = body;
			if (qs) options.qs = qs;
			if (!keep) {
				return (await this.helpers.httpRequestWithAuthentication.call(this, 'odileApi', options)) as IDataObject;
			}
			options.ignoreHttpStatusErrors = true;
			options.returnFullResponse = true;
			const response = (await this.helpers.httpRequestWithAuthentication.call(this, 'odileApi', options)) as {
				statusCode?: number;
				body?: unknown;
			};
			const status = response.statusCode ?? 200;
			const data = (response.body && typeof response.body === 'object' ? response.body : {}) as IDataObject;
			if ((status >= 200 && status < 300) || keep(status, data)) return data;
			throw new NodeApiError(this.getNode(), { ...data, httpCode: String(status) } as JsonObject, { httpCode: String(status) });
		};

		// A2A SendMessage or GetTask to one business. A task that ends in any state other than completed is returned as
		// data (not_found, a refusal, a limit) so a workflow can branch on it, whatever the HTTP status; a protocol error
		// stops the item.
		// biz null sends to the network endpoint itself (call_business needs no listed business).
		const a2a = async (biz: string | null, method: 'SendMessage' | 'GetTask', params: IDataObject, itemIndex: number) => {
			const path = biz === null ? '/a2a/v1' : `/a2a/v1/b/${encodeURIComponent(biz)}`;
			const response = await call('POST', path, { jsonrpc: '2.0', id: 1, method, params }, undefined,
				(_status, data) => data.jsonrpc === '2.0' && ('result' in data || 'error' in data));
			if (response.error) {
				throw new NodeApiError(this.getNode(), response.error as JsonObject, { itemIndex });
			}
			const task = ((response.result as IDataObject | undefined)?.task ?? {}) as IDataObject;
			const status = (task.status ?? {}) as IDataObject;
			const statusText = (((status.message as IDataObject | undefined)?.parts as IDataObject[] | undefined) ?? [])
				.map((part) => part.text)
				.filter(Boolean)
				.join('\n');
			const data: IDataObject = {};
			for (const artifact of (task.artifacts as IDataObject[] | undefined) ?? []) {
				for (const part of (artifact.parts as IDataObject[] | undefined) ?? []) {
					if (part.data && typeof part.data === 'object') Object.assign(data, part.data as IDataObject);
				}
			}
			const history = ((task.history as IDataObject[] | undefined) ?? []).map((message) => ({
				from: message.role === 'ROLE_USER' ? 'you' : 'business',
				text: ((message.parts as IDataObject[] | undefined) ?? []).map((part) => part.text).filter(Boolean).join('\n'),
			}));
			return {
				task_id: task.id,
				state: status.state,
				completed: status.state === 'TASK_STATE_COMPLETED',
				...(statusText ? { message: statusText } : {}),
				...(history.length ? { messages: history } : {}),
				...data,
			} as IDataObject;
		};

		const send = (biz: string | null, data: IDataObject, messageId: string, itemIndex: number) =>
			a2a(biz, 'SendMessage', {
				message: {
					messageId: messageId || crypto.randomUUID(),
					role: 'ROLE_USER',
					parts: [{ data, mediaType: 'application/json' }],
				},
			}, itemIndex);

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				let result: IDataObject | IDataObject[];

				if (resource === 'account') {
					result = operation === 'getDirectUsage' ? await call('GET', '/a2a/v1/usage') : await call('GET', '/v1/account');
				} else if (resource === 'line') {
					if (operation === 'getAll') {
						const response = await call('GET', '/v1/lines');
						result = (Array.isArray(response.lines) ? response.lines : Array.isArray(response.items) ? response.items : response) as IDataObject[] | IDataObject;
					} else {
						const lineId = encodeURIComponent(this.getNodeParameter('lineId', i) as string);
						if (operation === 'get') {
							result = await call('GET', `/v1/lines/${lineId}`);
						} else {
							const lineOptions = this.getNodeParameter('lineOptions', i, {}) as IDataObject;
							const qs: IDataObject = { limit: this.getNodeParameter('limit', i, 50) as number };
							if (lineOptions.before) qs.before = lineOptions.before;
							const response = await call('GET', `/v1/lines/${lineId}/${operation === 'getCalls' ? 'calls' : 'messages'}`, undefined, qs);
							result = (Array.isArray(response.items) ? response.items : response) as IDataObject[] | IDataObject;
						}
					}
				} else if (resource === 'business') {
					if (operation === 'lookUp') {
						const found = await call('GET', '/a2a/v1/resolve', undefined, { number: this.getNodeParameter('number', i) as string },
							(status, data) => status === 404 && data.error === 'not_found');
						if (found.error === 'not_found') {
							result = { listed: false, ...found };
						} else {
							// The business ID other operations need is only inside the agent card URL (/a2a/v1/b/<id>/agent-card.json).
							const card = typeof found.agent_card === 'string' ? /\/a2a\/v1\/b\/([^/?#]+)\/agent-card\.json/.exec(found.agent_card) : null;
							result = { listed: true, ...(card ? { business_id: decodeURIComponent(card[1]) } : {}), ...found };
						}
					} else if (operation === 'getCallResult') {
						// The status URL carries its own private token, so the API key is never sent with it, and only Odile's own
						// call status address is accepted.
						const statusUrl = (this.getNodeParameter('statusUrl', i) as string).trim();
						if (!/^https:\/\/api\.odilelabs\.com\/a2a\/v1\/voice\/dv_[a-f0-9]{24}\?t=\S+$/.test(statusUrl)) {
							throw new NodeOperationError(this.getNode(), 'Status URL must be the status_url that Call by Phone returned (https://api.odilelabs.com/a2a/v1/voice/...)', { itemIndex: i });
						}
						result = (await this.helpers.httpRequest({ method: 'GET', url: statusUrl, json: true, timeout: 30000 })) as IDataObject;
					} else {
						const biz = operation === 'callByPhone' ? null : (this.getNodeParameter('businessId', i) as string);
						const extra = this.getNodeParameter('additionalFields', i, {}) as IDataObject;
						const messageId = (extra.messageId as string) || '';
						const who = () => ({
							caller_name: this.getNodeParameter('callerName', i) as string,
							callback_number: this.getNodeParameter('callbackNumber', i) as string,
							need: this.getNodeParameter('need', i) as string,
						});
						let data: IDataObject;
						if (operation === 'checkAvailability') {
							data = { skill: 'check_availability', ...(extra.service ? { service: extra.service } : {}), ...(extra.date ? { date: extra.date } : {}) };
						} else if (operation === 'leaveMessage') {
							data = {
								skill: 'take_message',
								...who(),
								...(extra.onBehalfOf ? { on_behalf_of: extra.onBehalfOf } : {}),
								...(extra.urgency ? { urgency: extra.urgency } : {}),
							};
						} else if (operation === 'bookSlot') {
							data = { skill: 'book', slot: this.getNodeParameter('slot', i) as string, ...who(), ...(extra.service ? { service: extra.service } : {}) };
						} else if (operation === 'bookFirstAvailable') {
							const windows = ((this.getNodeParameter('windows', i, {}) as IDataObject).window as IDataObject[] | undefined) ?? [];
							if (!windows.length || windows.length > 5) {
								throw new NodeOperationError(this.getNode(), 'Add 1 to 5 windows', { itemIndex: i });
							}
							const options = windows.map((window) => {
								const option: IDataObject = { date: window.date };
								for (const key of ['after', 'before', 'service']) if (window[key]) option[key] = window[key];
								return option;
							});
							data = { skill: 'book_first_available', options, fallback: this.getNodeParameter('fallback', i, 'none') as string, ...who() };
						} else if (operation === 'callByPhone') {
							if (this.getNodeParameter('consent', i, false) !== true) {
								throw new NodeOperationError(this.getNode(), 'Turn on "The Person Asked for This Call". Odile phones a business only when the person asked for it.', { itemIndex: i });
							}
							const purpose = this.getNodeParameter('purpose', i, 'message') as string;
							const questions = purpose === 'information'
								? (((this.getNodeParameter('questions', i, {}) as IDataObject).question as IDataObject[] | undefined) ?? [])
									.map((question) => question.text as string)
									.filter(Boolean)
								: [];
							data = {
								skill: 'call_business',
								number: this.getNodeParameter('number', i) as string,
								business_name: this.getNodeParameter('businessName', i) as string,
								...who(),
								on_behalf_consent: true,
								purpose,
								...(questions.length ? { questions } : {}),
								...(extra.maxSeconds ? { max_seconds: extra.maxSeconds } : {}),
							};
						} else if (operation === 'cancelBooking') {
							data = {
								skill: 'cancel_booking',
								booking_id: this.getNodeParameter('bookingId', i) as string,
								cancel_token: this.getNodeParameter('cancelToken', i) as string,
								...(extra.reason ? { reason: extra.reason } : {}),
							};
						} else {
							throw new NodeOperationError(this.getNode(), `Unknown operation: ${operation}`, { itemIndex: i });
						}
						result = await send(biz, data, messageId, i);
					}
				} else if (resource === 'conversation') {
					const biz = this.getNodeParameter('businessId', i) as string;
					const threadId = this.getNodeParameter('threadId', i) as string;
					const conversationOptions = this.getNodeParameter('conversationOptions', i, {}) as IDataObject;
					const token = conversationOptions.threadToken ? { thread_token: conversationOptions.threadToken } : {};
					if (operation === 'getReplies') {
						result = await a2a(biz, 'GetTask', { id: threadId, ...token }, i);
					} else {
						result = await a2a(biz, 'SendMessage', {
							...token,
							message: {
								messageId: crypto.randomUUID(),
								role: 'ROLE_USER',
								taskId: threadId,
								parts: [{ text: this.getNodeParameter('text', i) as string }],
							},
						}, i);
					}
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown resource: ${resource}`, { itemIndex: i });
				}

				for (const json of Array.isArray(result) ? result : [result]) {
					output.push({ json, pairedItem: { item: i } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					output.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error.message, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [output];
	}
}
