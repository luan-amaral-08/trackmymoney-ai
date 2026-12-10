import type { AuthUser } from '../auth/auth-user.js';
import { AiController } from './ai.controller.js';
import type { AiLimitsService } from './ai-limits.service.js';

describe('AiController', () => {
  it('passes the authenticated user id and returns status shape', async () => {
    const result = {
      enabled: true,
      dailyLimit: 20,
      usedToday: 3,
      remainingToday: 17,
      resetsAt: '2026-01-01T00:00:00.000Z',
    };
    const limits = { getUserUsage: vi.fn().mockResolvedValue(result) };
    const controller = new AiController(limits as unknown as AiLimitsService);
    const user: AuthUser = { id: 'user-id', role: 'USER' };

    await expect(controller.status(user)).resolves.toEqual(result);
    expect(limits.getUserUsage).toHaveBeenCalledWith(user.id);
  });
});
