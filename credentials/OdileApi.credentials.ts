import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class OdileApi implements ICredentialType {
	name = 'odileApi';

	displayName = 'Odile API';

	icon: Icon = {
		light: 'file:../nodes/OdileDirect/odile.svg',
		dark: 'file:../nodes/OdileDirect/odile.dark.svg',
	};

	documentationUrl = 'https://odilelabs.com/developers';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Your Odile developer API key, from odilelabs.com/developers',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.odilelabs.com',
			url: '/v1/account',
		},
	};
}
