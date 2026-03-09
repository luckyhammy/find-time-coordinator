

import { ProcoreConnector, HTTPConnector, ConnectorRegistry, UploadResult } from '../connectors/uploadConnector';

const mockMetadata = {
  project: 'Test Project',
  area: 'Floor 1',
  trade: 'Electrical' as const,
  status: 'In Progress' as const,
  progressSummary: 'Rough-in 50%',
  percentComplete: 50,
  tags: ['rough-in'],
  risks: [] as string[],
  nextSteps: [] as string[],
  materialsOnSite: [] as string[],
};

describe('ProcoreConnector', () => {
  it('should return success and externalId', async () => {
    const connector = new ProcoreConnector();
    const result = await connector.upload(
      { uri: 'file:///photo.jpg', type: 'image' },
      mockMetadata
    );
    expect(result.success).toBe(true);
    expect(result.message).toContain('Procore');
    expect(result.externalId).toBeDefined();
    expect(result.externalId).toMatch(/^procore-/);
  });
});

describe('HTTPConnector', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('should return success when server returns 200', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ id: 'ext-123' }),
      } as Response)
    );
    const connector = new HTTPConnector('https://httpbin.org/post');
    const result = await connector.upload(
      { uri: 'file:///photo.jpg', type: 'image' },
      mockMetadata
    );
    expect(result.success).toBe(true);
    expect(result.externalId).toBeDefined();
  });

  it('should return failure when server returns non-ok', async () => {
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: false, status: 500 } as Response)
    );
    const connector = new HTTPConnector('https://example.com/upload');
    const result = await connector.upload(
      { uri: 'file:///photo.jpg', type: 'image' },
      mockMetadata
    );
    expect(result.success).toBe(false);
    expect(result.message).toContain('500');
  });

  it('should return failure on network error', async () => {
    global.fetch = jest.fn(() => Promise.reject(new Error('Network error')));
    const connector = new HTTPConnector('https://example.com/upload');
    const result = await connector.upload(
      { uri: 'file:///photo.jpg', type: 'image' },
      mockMetadata
    );
    expect(result.success).toBe(false);
    expect(result.message).toContain('Network error');
  });
});

describe('ConnectorRegistry', () => {
  it('should list registered connectors', () => {
    const registry = new ConnectorRegistry();
    const list = registry.list();
    expect(list.length).toBeGreaterThanOrEqual(2);
    const ids = list.map((c) => c.id);
    expect(ids).toContain('procore');
    expect(ids).toContain('http');
  });

  it('should return failure for unknown connector id', async () => {
    const registry = new ConnectorRegistry();
    const result = await registry.upload(
      'unknown',
      { uri: 'file:///x', type: 'image' },
      {}
    );
    expect(result.success).toBe(false);
    expect(result.message).toContain('not found');
  });
});
