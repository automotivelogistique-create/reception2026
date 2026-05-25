import { useRef, useCallback, useState } from 'react';
import { useToast } from '../components/Toast';

export interface MutationTask {
  id: string;
  execute: () => Promise<any>;
  snapshot: any;
  rollback: (snapshot: any) => void;
  onSuccess?: () => void;
}

export function useMutationQueue() {
  const queueRef = useRef<MutationTask[]>([]);
  const isProcessingRef = useRef(false);
  const pendingIdsRef = useRef<Set<string>>(new Set());
  const [pendingCount, setPendingCount] = useState(0);
  const { toast } = useToast();

  const processQueue = useCallback(async () => {
    if (isProcessingRef.current || queueRef.current.length === 0) return;
    isProcessingRef.current = true;

    const task = queueRef.current[0];

    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await task.execute();
        task.onSuccess?.();
        queueRef.current.shift();
        pendingIdsRef.current.delete(task.id);
        setPendingCount(queueRef.current.length);
        isProcessingRef.current = false;
        processQueue();
        return;
      } catch (err) {
          const msg = (err as Error).message || 'modification annulée';
          const isAuthError = msg.includes('administrateur') || msg.includes('Token') || msg.includes('invalide') || msg.includes('expire');
          if (isAuthError) {
            task.rollback(task.snapshot);
            toast(msg, 'error');
            queueRef.current.shift();
            pendingIdsRef.current.delete(task.id);
            setPendingCount(queueRef.current.length);
            isProcessingRef.current = false;
            processQueue();
            return;
          }
        if (attempt === 2) {
          task.rollback(task.snapshot);
          toast(`Erreur réseau : ${msg}`, 'error');
          queueRef.current.shift();
          pendingIdsRef.current.delete(task.id);
          setPendingCount(queueRef.current.length);
          isProcessingRef.current = false;
          processQueue();
          return;
        }
        await new Promise(r => setTimeout(r, 1000));
      }
    }
  }, [toast]);

  const enqueue = useCallback((task: MutationTask) => {
    if (pendingIdsRef.current.has(task.id)) {
      const idx = queueRef.current.findIndex(t => t.id === task.id);
      if (idx >= 0) queueRef.current[idx] = task;
      return;
    }
    pendingIdsRef.current.add(task.id);
    queueRef.current.push(task);
    setPendingCount(queueRef.current.length);
    processQueue();
  }, [processQueue]);

  const clearQueue = useCallback(() => {
    queueRef.current = [];
    pendingIdsRef.current.clear();
    isProcessingRef.current = false;
    setPendingCount(0);
  }, []);

  return { enqueue, clearQueue, pendingCount };
}
