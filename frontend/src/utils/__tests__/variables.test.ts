import { describe, it, expect } from 'vitest';
import type { EnvironmentVariable } from '../../store/environmentStore';
import { substituteVariables, substituteVariablesInObject, getActiveVariables } from '../variables';

describe('substituteVariables', () => {
  it('replaces a single variable', () => {
    const variables: EnvironmentVariable[] = [
      { key: 'baseUrl', value: 'https://api.example.com', enabled: true },
    ];

    const result = substituteVariables('{{baseUrl}}/users', variables);

    expect(result).toBe('https://api.example.com/users');
  });

  it('replaces multiple variables in the same text', () => {
    const variables: EnvironmentVariable[] = [
      { key: 'baseUrl', value: 'https://api.example.com', enabled: true },
      { key: 'version', value: 'v1', enabled: true },
    ];

    const result = substituteVariables('{{baseUrl}}/{{version}}/users', variables);

    expect(result).toBe('https://api.example.com/v1/users');
  });

  it('does not replace disabled variables', () => {
    const variables: EnvironmentVariable[] = [
      { key: 'apiKey', value: 'secret123', enabled: false },
    ];

    const result = substituteVariables('{{apiKey}}', variables);

    expect(result).toBe('{{apiKey}}');
  });

  it('correctly handles regex-special characters in variable keys', () => {
    const variables: EnvironmentVariable[] = [
      { key: 'api.key', value: 'api-value', enabled: true },
      { key: 'user+name', value: 'john', enabled: true },
      { key: 'token(1)', value: 'abc123', enabled: true },
    ];

    const result = substituteVariables(
      '{{api.key}} {{user+name}} {{token(1)}} {{apiXkey}}',
      variables
    );

    expect(result).toBe('api-value john abc123 {{apiXkey}}');
  });
});

describe('substituteVariablesInObject', () => {
  it('substitutes variables in nested objects', () => {
    const variables: EnvironmentVariable[] = [
      { key: 'baseUrl', value: 'https://api.example.com', enabled: true },
    ];

    const input = {
      request: {
        url: '{{baseUrl}}/users',
      },
    };

    const result = substituteVariablesInObject(input, variables);

    expect(result).toEqual({
      request: {
        url: 'https://api.example.com/users',
      },
    });
  });

  it('substitutes variables inside arrays', () => {
    const variables: EnvironmentVariable[] = [{ key: 'apiKey', value: 'secret123', enabled: true }];

    const input = {
      headers: ['Authorization: Bearer {{apiKey}}', 'Content-Type: application/json'],
    };

    const result = substituteVariablesInObject(input, variables);

    expect(result).toEqual({
      headers: ['Authorization: Bearer secret123', 'Content-Type: application/json'],
    });
  });
});

describe('getActiveVariables', () => {
  const environments = [
    {
      id: 1,
      variables: [{ key: 'baseUrl', value: 'https://dev.example.com', enabled: true }],
    },
    {
      id: 2,
      variables: [{ key: 'baseUrl', value: 'https://prod.example.com', enabled: true }],
    },
  ];

  it('returns variables from the active environment', () => {
    const result = getActiveVariables(environments, 2);

    expect(result).toEqual([{ key: 'baseUrl', value: 'https://prod.example.com', enabled: true }]);
  });

  it('returns an empty array when no environment is active', () => {
    const result = getActiveVariables(environments, null);

    expect(result).toEqual([]);
  });

  it('returns an empty array when the active environment does not exist', () => {
    const result = getActiveVariables(environments, 99);

    expect(result).toEqual([]);
  });
});
