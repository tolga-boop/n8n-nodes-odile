# Odile Direct for n8n

Use Odile Direct from an n8n workflow to find a business, send a request,
read replies, and manage a call or a deposit booking.

The node exposes the ten Direct tools as operations. Their fields and
descriptions come from the Direct tool schemas.

## Install

On a self-hosted n8n instance, open **Settings > Community nodes**,
select **Install**, and enter `n8n-nodes-odile`.
The package must be published before n8n can install it by name.

## Credentials

Create an **Odile Direct API** credential and enter your API key when
an operation needs a signed-in account. The credential is optional.
Without a key, lookups are free and requests use the available free
monthly allowance, subject to Direct's limits and operation requirements.

## Use

1. Add an **Odile Direct** node to a workflow.
2. Choose an operation and fill in its fields.
3. For object or array fields, enter valid JSON.
4. Run the node and use the returned JSON in the next step.

Use `Find Business Agent` to look up a business by its E.164 phone
number before sending a request. Use `Get M2m Network` for the current
network card and `Get Direct Usage` for your account's usage.

Some operations contact a business or place a call. Read their field
and tool descriptions, obtain any required permission, and reuse the
request ID when retrying.

[Developer documentation](https://odilelabs.com/developers) ·
[Pricing](https://odilelabs.com/pricing)

MIT license. Made by Odile Labs.
