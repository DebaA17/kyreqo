import { describe, it, expect } from 'vitest';
import type { EnvironmentVariable } from '../../store/environmentStore';
import { substituteVariables, substituteVariablesInObject, getActiveVariables } from '../variables';

describe('substituteVariables', () => {
  it('replaces a single variable', () => {
    const variables: EnvironmentVariable[] = [
      { key: 'baseUrl', value: 'https://api.example.com', enabled: true },
    ];

    expect(substituteVariables('{{baseUrl}}/users', variables)).toBe(
      'https://api.example.com/users'
    );
  });

  it('replaces multiple variables in the same text', () => {
    const variables: EnvironmentVariable[] = [
      { key: 'baseUrl', value: 'https://api.example.com', enabled: true },
      { key: 'version', value: 'v2', enabled: true },
    ];

    expect(substituteVariables('{{baseUrl}}/{{version}}/items', variables)).toBe(
      'https://api.example.com/v2/items'
    );
  });

  it('ignores disabled variables', () => {
    const variables: EnvironmentVariable[] = [
      { key: 'apiKey', value: 'value-123', enabled: false },
    ];

    expect(substituteVariables('{{apiKey}}', variables)).toBe('{{apiKey}}');
  });

  it('escapes regex-special characters in variable keys', () => {
    const variables: EnvironmentVariable[] = [
      { key: 'api.key', value: 'dot-val', enabled: true },
      { key: 'user+id', value: 'plus-val', enabled: true },
      { key: 'item[0]', value: 'bracket-val', enabled: true },
    ];

    const result = substituteVariables(
      '{{api.key}} {{user+id}} {{item[0]}} {{apiXkey}}',
      variables
    );

    expect(result).toBe('dot-val plus-val bracket-val {{apiXkey}}');
  });
});

describe('substituteVariablesInObject', () => {
  it('replaces variables inside nested objects and arrays', () => {
    const variables: EnvironmentVariable[] = [
      { key: 'host', value: 'https://api.example.com', enabled: true },
      { key: 'clientId', value: 'client-123', enabled: true },
    ];

    const input = {
      request: {
        url: '{{host}}/v1/data',
        headers: ['X-Client-Id: {{clientId}}', 'Accept: application/json'],
      },
    };

    expect(substituteVariablesInObject(input, variables)).toEqual({
      request: {
        url: 'https://api.example.com/v1/data',
        headers: ['X-Client-Id: client-123', 'Accept: application/json'],
      },
    });
  });
});

describe('getActiveVariables', () => {
  const environments = [
    {
      id: 1,
      variables: [{ key: 'env', value: 'dev', enabled: true }],
    },
    {
      id: 2,
      variables: [{ key: 'env', value: 'prod', enabled: true }],
    },
  ];

  it('returns variables for the active environment', () => {
    expect(getActiveVariables(environments, 2)).toEqual([
      { key: 'env', value: 'prod', enabled: true },
    ]);
  });

  it('returns an empty array when activeEnvironmentId is null or missing', () => {
    expect(getActiveVariables(environments, null)).toEqual([]);
    expect(getActiveVariables(environments, 999)).toEqual([]);
  });
});
