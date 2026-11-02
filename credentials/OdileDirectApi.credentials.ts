import type { ICredentialType, INodeProperties } from 'n8n-workflow';

export class OdileDirectApi implements ICredentialType {
  name = 'odileDirectApi';
  displayName = 'Odile Direct API';
  documentationUrl = 'https://odilelabs.com/developers';
  properties: INodeProperties[] = [{ displayName: 'API Key', name: 'apiKey', type: 'string', typeOptions: { password: true }, default: '' }];
  authenticate = { type: 'generic' as const, properties: { headers: { Authorization: '=Bearer {{$credentials.apiKey}}' } } };
}
