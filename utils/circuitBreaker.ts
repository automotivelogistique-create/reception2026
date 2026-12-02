// Circuit Breaker pattern for sync operations
// Prevents repeated failures from overwhelming the system during backend outages

import { SYNC_CONFIG } from '../config/sync';

type CBState = 'closed' | 'open' | 'half_open';

export class CircuitBreaker {
  private state: CBState = 'closed';
  private failureCount = 0;
  private lastFailureTime = 0;
  onStateChange?: (state: CBState) => void;

  constructor(
    private threshold: number = SYNC_CONFIG.CIRCUIT_BREAKER_THRESHOLD,
    private resetMs: number = SYNC_CONFIG.CIRCUIT_BREAKER_RESET_MS
  ) {}

  get isOpen(): boolean {
    return this.state === 'open';
  }

  get currentState(): CBState {
    return this.state;
  }

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === 'open') {
      if (Date.now() - this.lastFailureTime > this.resetMs) {
        this.state = 'half_open';
        this.onStateChange?.('half_open');
      } else {
        throw new Error('[SYNC] Circuit breaker OPEN — skipping sync');
      }
    }

    try {
      const result = await fn();
      if (this.failureCount > 0 || this.state !== 'closed') {
        this.failureCount = 0;
        this.state = 'closed';
        this.onStateChange?.('closed');
      }
      return result;
    } catch (e) {
      this.failureCount++;
      this.lastFailureTime = Date.now();
      if (this.state === 'half_open') {
        this.state = 'open';
        this.onStateChange?.('open');
      } else if (this.failureCount >= this.threshold) {
        this.state = 'open';
        this.onStateChange?.('open');
      }
      throw e;
    }
  }

  reset() {
    this.failureCount = 0;
    this.state = 'closed';
    this.onStateChange?.('closed');
  }
}
