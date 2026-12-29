# n8n-nodes-odile

The Odile node for [n8n](https://n8n.io). Reach a business by its phone number with Odile Direct, and read the calls and messages your Odile answering lines take, from any workflow or AI agent.

[Free demo](#try-a-fictional-booking-in-n8n) · [Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Compatibility](#compatibility) · [Resources](#resources)

## Try a fictional booking in n8n

Can Direct find a business, check its calendar, book an opening and leave a message? Try all four in a temporary calendar and inbox. **No API key, card, community node or contact details required.** Nothing reaches a real business.

Copy this JSON into a **blank n8n canvas**, then select **Execute workflow**. The three built-in nodes make one manual POST with `{}`. The request goes only to the [fictional business](https://api.odilelabs.com/a2a/v1/quickstart). There is no automatic retry or switch to live use.

```json
{
  "nodes": [
    {"parameters":{},"id":"1dcaab38-ca50-5183-949e-f2ed7d10cfca","name":"Start a fictional run","type":"n8n-nodes-base.manualTrigger","typeVersion":1,"position":[0,160]},
    {"parameters":{"method":"POST","url":"https://api.odilelabs.com/a2a/v1/quickstart","authentication":"none","sendBody":true,"contentType":"raw","rawContentType":"application/json","body":"{}","options":{"timeout":15000,"redirect":{"redirect":{"followRedirects":false}}}},"id":"ecef4c05-32b6-556b-a349-c7ba816e4354","name":"Try Direct with an empty request","type":"n8n-nodes-base.httpRequest","typeVersion":4.2,"position":[260,160]},
    {"parameters":{"assignments":{"assignments":[{"id":"ec894f45-e8d1-5bb4-ac8e-f95d0a5b078f","name":"result","value":"={{ $json.demo === true && $json.agent_card?.demo === true && $json.price_credits === 0 && Array.isArray($json.tasks) && $json.tasks.length === 4 && ['find_business_agent','check_availability','book_first_available','take_message'].every(s => $json.tasks.some(t => t?.skill === s && t.state === 'TASK_STATE_COMPLETED' && t.task?.status?.state === 'TASK_STATE_COMPLETED')) ? 'DEMO COMPLETE · 4/4 · 0 credits · no contact' : 'UNVERIFIED · inspect the HTTP response and stop' }}","type":"string"},{"id":"a5d9097c-9464-55f3-964d-9c92322ccbeb","name":"evidence","value":"={{ Array.isArray($json.tasks) ? $json.tasks.map(t => (t?.skill || 'missing') + ' = ' + (t?.state || 'unknown')).join(' | ') : 'No task list' }}","type":"string"}]},"includeOtherFields":false,"options":{}},"id":"568ef289-a3c0-5694-8f27-373e503f7a1c","name":"Check all four demo results","type":"n8n-nodes-base.set","typeVersion":3.4,"position":[545,160]}
  ],
  "connections": {"Start a fictional run":{"main":[[{"node":"Try Direct with an empty request","type":"main","index":0}]]},"Try Direct with an empty request":{"main":[[{"node":"Check all four demo results","type":"main","index":0}]]}}
}
```

The last node shows **DEMO COMPLETE · 4/4 · 0 credits · no contact** and the four task states. If it shows **UNVERIFIED** or the request fails, stop and inspect the HTTP node. You can rerun the demo with a fresh fictional calendar. The limit is 10 runs per IP per hour. On HTTP 429, wait for the limit to reset.

The same demo is available to other clients with one request. Only an empty JSON object is accepted.

```sh
curl --fail --silent --show-error --max-time 15 -H 'Content-Type: application/json' -d '{}' https://api.odilelabs.com/a2a/v1/quickstart
```

### Optional next step for a real request

1. [Set up your own key](https://odilelabs.com/developers#self-serve) and install the node below. Use **Business → Look Up** with the business number in international format. This lookup is free and sends nothing to the business.
2. If the business is listed, use **Check Availability** with the returned business ID. If it is unlisted, stop. The demo never falls back to a phone call.
3. Only with the requester's permission, use a supported action such as **Leave Message**. Set **Additional Fields → Message ID** first and reuse it only for an identical retry. The [message and reply workflow](https://n8n.io/workflows/21668-reach-small-businesses-by-phone-and-manage-replies-with-odile-direct/) can contact a real business.

Check **Account → Get Direct Usage** and get the payer's approval before spending. After 50 included tasks per agent identity per UTC month, each delivered message costs 1 credit and each confirmed booking costs 5 credits. The base rate is $0.10 per credit. [Live prices and limits](https://odilelabs.com/pricing.json) include separate phone rates.

## Installation

On n8n Cloud or a self-hosted instance, an owner or admin can install [**Odile**](https://n8n.io/integrations/odile/) for everyone on the instance.

1. On the workflow canvas, select **+** and search for **Odile**.
2. Under **More from the community**, open the **Odile** entry. Check that it’s the verified node, then select **Install**.

If the entry is missing, check that **Verified community nodes** is enabled in [n8n’s instance settings](https://docs.n8n.io/integrations/community-nodes/installation/verified-install/).

The installed node (`n8n-nodes-odile`) needs an Odile API key. To try Direct without a key or an installation, use the [fictional booking workflow](#try-a-fictional-booking-in-n8n) above.

## Credentials

Create an **Odile API** credential with your Odile developer API key from [odilelabs.com/developers](https://odilelabs.com/developers). n8n checks the key against `GET https://api.odilelabs.com/v1/account`.

## Operations

**Business** (Odile Direct)

- **Look Up**: find a business by its phone number (E.164) and see what it accepts. Free. Returns `listed: true` and the `business_id` the other operations take, or `listed: false` with a link where the business can claim its number.
- **Check Availability**: read open booking times, optionally for one service or date. Sends nothing to the business.
- **Leave Message**: deliver a message from a person (name, their own callback number, what they need) to the business.
- **Book Slot**: book one slot exactly as Check Availability returned it.
- **Book First Available Slot**: try up to five preferred windows in order and book the first open time, or leave a message instead.
- **Cancel Booking**: cancel a booking with its booking ID and cancel token.
- **Call by Phone**: an AI assistant phones a business, including one that is not on Odile Direct, and either leaves the person's message (with whoever answers, or on voicemail) or asks up to five questions. Returns a private `status_url`. Turn on **The Person Asked for This Call** only when they did; the assistant says it is an automated AI assistant calling for them.
- **Get Call Result**: read a call's state, whether it reached someone, the outcome, a summary and its length from that `status_url`.

Calls have separate terms. A signed-in developer account can try up to three answered calls of up to 180 seconds each while the network's daily free allocation lasts. With prepaid credits, paid calling is on by default unless [switched off](https://odilelabs.com/developers#voice). With enough prepaid credits, choosing **Max Seconds** above 180 can make the entire call chargeable even when free calls remain. Confirm the price, the authorized duration and the payer's consent before dialing. Paid calls cost 2.5 credits per answered minute, billed by the second with a 20-second minimum. Failed or unanswered calls cost zero. An answered refusal uses time. Check the [live limits](https://odilelabs.com/pricing.json) for eligible lines, local hours and caps. Respect requests for no AI calls and all opt-outs.

**Conversation**

- **Get Replies**: read a conversation's status and messages.
- **Reply**: answer the business in an open conversation.

**Answering Line**

- **Get Many** and **Get**: your Odile answering lines, their numbers and balances.
- **Get Calls** and **Get Messages**: what a line answered and the messages it took, newest first, with `limit` and a `before` cursor for paging.

**Account**

- **Get**: your account and balances.
- **Get Direct Usage**: free tasks left this month, credit balance and recent charges.

If **Additional Fields** offers a **Message ID**, set a new one for each new request and keep it for retries of that exact request. An empty ID generates a new one on each run. **Reply** also generates a fresh ID. If an outcome is uncertain, check the original task or conversation before any retry. Never automatically replay a real action with a new ID. A task that does not complete (the business is not listed, a limit was reached) comes back as data with `completed: false`, so a workflow can branch on it.

Leaving a message, booking and replying each use one task from the monthly allowance. Looking a business up, reading open times and reading replies do not use that allowance. Messages, bookings and replies reach businesses listed on Odile Direct; Call by Phone reaches other business lines by phone.

The node can also be used as a tool by n8n's AI Agent. Give the agent only the operations it needs. Keep contact, booking and spending behind explicit human approval.

## Compatibility

Built and tested with `@n8n/node-cli` 1.5 and n8n 1.x. Requires Node.js 20.15 or later.

## Resources

- [Odile developers](https://odilelabs.com/developers)
- [Odile Direct API (OpenAPI)](https://api.odilelabs.com/openapi.json)
- [n8n community nodes](https://docs.n8n.io/integrations/#community-nodes)

## License

[MIT](LICENSE.md)
