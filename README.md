# n8n-nodes-odile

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

Each account includes 50 Direct tasks a month: leaving a message, booking and replying count one each; looking a business up, reading open times and reading replies do not count. Only businesses listed on Odile Direct can receive requests.

The node can also be used as a tool by n8n's AI Agent.

## Compatibility

Built and tested with `@n8n/node-cli` 1.5 and n8n 1.x. Requires Node.js 20.15 or later.

## Resources

- [Odile developers](https://odilelabs.com/developers)
- [Odile Direct API (OpenAPI)](https://api.odilelabs.com/openapi.json)
- [n8n community nodes](https://docs.n8n.io/integrations/#community-nodes)

## License

[MIT](LICENSE.md)
