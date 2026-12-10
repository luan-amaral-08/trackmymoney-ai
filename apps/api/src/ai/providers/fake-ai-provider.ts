import type {
  AiGenerationRequest,
  AiGenerationResult,
  AiProvider,
} from '../ai-provider.js';

export class FakeAiProvider implements AiProvider {
  readonly name = 'fake';
  readonly model = 'fake';
  private readonly handlers = new Map<
    string,
    // oxlint-disable-next-line typescript/no-redundant-type-constituents
    (request: AiGenerationRequest) => unknown | Promise<unknown>
  >();
  readonly calls: AiGenerationRequest[] = [];
  private readonly fakeDelayMs: number;

  constructor(fakeDelayMs = 0) {
    this.fakeDelayMs = fakeDelayMs;
  }

  register(
    schemaName: string,
    // oxlint-disable-next-line typescript/no-redundant-type-constituents
    handler: (request: AiGenerationRequest) => unknown | Promise<unknown>,
  ): void {
    this.handlers.set(schemaName, handler);
  }

  getCalls(): AiGenerationRequest[] {
    return [...this.calls];
  }

  async generate(request: AiGenerationRequest): Promise<AiGenerationResult> {
    this.calls.push(request);
    const handler = this.handlers.get(request.schemaName);
    if (!handler) {
      throw new Error(
        `No fake handler registered for schema '${request.schemaName}'`,
      );
    }

    if (this.fakeDelayMs > 0) {
      await new Promise<void>((resolve, reject) => {
        if (request.signal.aborted) {
          reject(request.signal.reason);
          return;
        }
        const timeout = setTimeout(resolve, this.fakeDelayMs);
        request.signal.addEventListener(
          'abort',
          () => {
            clearTimeout(timeout);
            reject(request.signal.reason);
          },
          { once: true },
        );
      });
    }
    if (request.signal.aborted) {
      throw request.signal.reason;
    }

    const json = await handler(request);
    const inputTokens = request.input.reduce((total, part) => {
      if (part.type === 'text') return total + Math.ceil(part.text.length / 4);
      return total + 800;
    }, 0);
    const outputTokens = Math.ceil(JSON.stringify(json).length / 4);

    return {
      json,
      usage: { inputTokens, outputTokens },
      model: this.model,
    };
  }
}
