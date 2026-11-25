export type SaveResult = { ok: boolean; id: string; updatedAt: string };

type QueuedRequest = {
  fn: () => Promise<Response>;
  resolve: (r: SaveResult | null) => void;
  reject: (e: Error) => void;
};

export class OrderRequestQueue {
  private queues = new Map<string, QueuedRequest[]>();
  private processing = new Set<string>();

  private latencySamples: number[] = [];
  private readonly MAX_SAMPLES = 20;

  getAverageLatency(): number {
    if (this.latencySamples.length === 0) return 500;
    const sum = this.latencySamples.reduce((a, b) => a + b, 0);
    return Math.round(sum / this.latencySamples.length);
  }

  enqueue(orderId: string, fn: () => Promise<Response>): Promise<SaveResult | null> {
    return new Promise((resolve, reject) => {
      if (!this.queues.has(orderId)) {
        this.queues.set(orderId, []);
      }
      this.queues.get(orderId)!.push({ fn, resolve, reject });
      this.processQueue(orderId);
    });
  }

  private async processQueue(orderId: string) {
    if (this.processing.has(orderId)) return;
    this.processing.add(orderId);

    const queue = this.queues.get(orderId);
    while (queue && queue.length > 0) {
      const { fn, resolve, reject } = queue.shift()!;
      const start = performance.now();
      try {
        const res = await fn();
        const elapsed = performance.now() - start;
        this.latencySamples.push(elapsed);
        if (this.latencySamples.length > this.MAX_SAMPLES) {
          this.latencySamples.shift();
        }

        if (res.ok) {
          const json: SaveResult = await res.json().catch(() => ({
            ok: true,
            id: orderId,
            updatedAt: new Date().toISOString(),
          }));
          resolve(json);
        } else {
          resolve(null);
        }
      } catch (e) {
        reject(e as Error);
      }
    }

    this.processing.delete(orderId);
    this.queues.delete(orderId);
  }
}
