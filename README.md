# n8n-nodes-odile

**Watch one model for 30 days.** A workflow that runs every morning can cost more when the model price changes. [Compare model costs free](https://splitfetch.com/models) or [set up a SplitFetch budget watch](https://splitfetch.com/workspace?pkg=npm-n8n-nodes-odile#watchdog). A one-time $5 buys 100 credits for one watch. Review daily estimates in your workspace. Public rates only. No access to your bill, automatic blocking or renewal. The link identifies this package at checkout. Installing it sends no referral and starts no purchase.


The Odile node for [n8n](https://n8n.io). Reach a business by its phone number with Odile Direct, and read the calls and messages your Odile answering lines take, from any workflow or AI agent.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Compatibility](#compatibility) · [Resources](#resources)

## Installation

In n8n, open **Settings > Community Nodes**, select **Install**, and enter `n8n-nodes-odile`. See n8n's [community nodes guide](https://docs.n8n.io/integrations/community-nodes/installation/) for details.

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

Calls are a paid pilot: 2.5 credits per answered minute, billed by the second with a 20-second minimum; failed and unanswered calls cost nothing. They need prepaid credits and **Calls to businesses** switched on at [odilelabs.com/developers](https://odilelabs.com/developers#voice). Odile only phones landlines, fixed VoIP and US business VoIP lines, between 08:00 and 21:00 at the business, at most once per number per account per day and 50 calls per account per day. A business that set "no AI calls" is never phoned, and anyone who opts out is never called again.

**Conversation**

- **Get Replies**: read a conversation's status and messages.
- **Reply**: answer the business in an open conversation.

**Answering Line**

- **Get Many** and **Get**: your Odile answering lines, their numbers and balances.
- **Get Calls** and **Get Messages**: what a line answered and the messages it took, newest first, with `limit` and a `before` cursor for paging.

**Account**

- **Get**: your account and balances.
- **Get Direct Usage**: free tasks left this month, credit balance and recent charges.

Every send carries an optional **Message ID**. Reuse it only to retry the same request; Odile returns the first result instead of sending twice. A task that does not complete (the business is not listed, a limit was reached) comes back as data with `completed: false`, so a workflow can branch on it.

Each account includes 50 Direct tasks a month: leaving a message, booking and replying count one each; looking a business up, reading open times and reading replies do not count. Messages, bookings and replies reach businesses listed on Odile Direct; Call by Phone reaches other business lines by phone.

The node can also be used as a tool by n8n's AI Agent.

## Compatibility

Built and tested with `@n8n/node-cli` 1.5 and n8n 1.x. Requires Node.js 20.15 or later.

## Resources

- [Odile developers](https://odilelabs.com/developers)
- [Odile Direct API (OpenAPI)](https://api.odilelabs.com/openapi.json)
- [n8n community nodes](https://docs.n8n.io/integrations/#community-nodes)

## License

[MIT](LICENSE.md)
