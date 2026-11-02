import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import type { IDataObject, IExecuteFunctions, INodeExecutionData, INodeType, INodeTypeDescription } from 'n8n-workflow';
import { fields, properties } from './operations';

export class OdileDirect implements INodeType {
  description: INodeTypeDescription = {
    displayName: 'Odile Direct', name: 'odileDirect', icon: 'file:odile.svg', group: ['transform'], version: 1,
    subtitle: '={{$parameter["operation"]}}',
    description: 'Odile Direct for n8n: reach a business by its phone number from a workflow (look it up, leave a message, book a time, call) through the Odile Direct MCP server.',
    defaults: { name: 'Odile Direct' }, inputs: [NodeConnectionTypes.Main], outputs: [NodeConnectionTypes.Main],
    credentials: [{ name: 'odileDirectApi', required: false }], properties,
  };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const output: INodeExecutionData[] = [];
    for (let i = 0; i < this.getInputData().length; i++) {
      try {
        const name = this.getNodeParameter('operation', i) as string;
        if (!fields[name]) throw new Error(`Unknown operation: ${name}`);
        const args: IDataObject = {};
        for (const field of fields[name]) {
          const value = this.getNodeParameter(field.name, i);
          if (!field.required && (value === '' || value === undefined || value === null)) continue;
          args[field.name] = field.type === 'json' && typeof value === 'string' ? JSON.parse(value) : value;
        }
        const options = {
          method: 'POST' as const, url: 'https://odilelabs.com/mcp/direct',
          headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
          body: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
          json: true, encoding: 'text' as const, timeout: 30000, sendCredentialsOnCrossOriginRedirect: false,
        };
        const configured = this.getNode().credentials?.odileDirectApi;
        const credentials = configured ? await this.getCredentials('odileDirectApi') : undefined;
        const response = credentials?.apiKey
          ? await this.helpers.httpRequestWithAuthentication.call(this, 'odileDirectApi', options)
          : await this.helpers.httpRequest(options);
        let body = response;
        if (typeof body === 'string') {
          try { body = JSON.parse(body); } catch {
            const data = body.split(/\r?\n\r?\n/).map((event: string) => event.split(/\r?\n/).filter((line: string) => line.startsWith('data:')).map((line: string) => line.slice(5).trimStart()).join('\n')).filter(Boolean);
            body = JSON.parse(data[data.length - 1] ?? body);
          }
        }
        if (body?.error) throw new Error(body.error.message ?? String(body.error));
        const result = body?.result;
        if (!result || typeof result !== 'object') throw new Error('Invalid JSON-RPC response: missing result');
        const text = (result.content ?? []).filter((part: { type: string }) => part.type === 'text').map((part: { text: string }) => part.text).join('\n');
        if (result.isError) {
          // A refusal the server states as JSON (not_found with claim_url, a limit) is an answer a workflow branches on, not a crash.
          let refusal: unknown; try { refusal = JSON.parse(text); } catch { refusal = undefined; }
          if (refusal && typeof refusal === 'object' && !Array.isArray(refusal)) { output.push({ json: refusal as IDataObject, pairedItem: { item: i } }); continue; }
          throw new Error(text || 'Direct tool failed');
        }
        let value = result.structuredContent;
        if (value === undefined) { try { value = JSON.parse(text); } catch { value = text; } }
        output.push({ json: value !== null && typeof value === 'object' && !Array.isArray(value) ? value : { result: value }, pairedItem: { item: i } });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (!this.continueOnFail()) throw new NodeOperationError(this.getNode(), message, { itemIndex: i });
        output.push({ json: { error: message }, pairedItem: { item: i } });
      }
    }
    return [output];
  }
}
