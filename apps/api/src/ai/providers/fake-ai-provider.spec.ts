import { z } from 'zod';
import { FakeAiProvider } from './fake-ai-provider.js';

describe('FakeAiProvider', () => {
  const request = {
    feature: 'ASK' as const,
    system: 'system',
    input: [
      { type: 'text' as const, text: '12345678' },
      { type: 'image' as const, mimeType: 'image/png' as const, data: new Uint8Array() },
    ],
    schemaName: 'test',
    jsonSchema: z.toJSONSchema(z.object({ ok: z.boolean() })),
    maxOutputTokens: 100,
    signal: new AbortController().signal,
  };

  it('calls handlers and estimates tokens', async () => {
    const provider = new FakeAiProvider();
    provider.register('test', () => ({ ok: true }));
    const result = await provider.generate(request);
    expect(result.model).toBe('fake');
    expect(result.usage.inputTokens).toBe(802);
    expect(result.usage.outputTokens).toBe(3);
    expect(provider.calls).toContain(request);
  });

  it('throws for missing handlers', async () => {
    await expect(new FakeAiProvider().generate(request)).rejects.toThrow(
      "No fake handler registered for schema 'test'",
    );
  });

  it('respects abort delay', async () => {
    vi.useFakeTimers();
    const provider = new FakeAiProvider(100);
    provider.register('test', () => ({ ok: true }));
    const controller = new AbortController();
    const promise = provider.generate({ ...request, signal: controller.signal });
    controller.abort(new Error('cancelled'));
    await expect(promise).rejects.toThrow('cancelled');
    vi.useRealTimers();
  });
});
