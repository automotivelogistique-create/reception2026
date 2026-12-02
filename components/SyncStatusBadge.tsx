// Composant d'indicateur visuel de statut de synchronisation
// Affiche un badge compact dans le header global montrant l'état de connexion et le nombre d'opérations en attente

import React from 'react';
import { useOfflineSync } from '../hooks/useOfflineSync';
import type { SyncStatus, SyncMetrics } from '../types/sync';

interface SyncStatusBadgeProps {
  className?: string;
  sseState?: { status: SyncStatus; metrics: SyncMetrics };
}

type BadgeStyle = { bg: string; icon: string; label: string };

function getBadgeStyle(status: SyncStatus): BadgeStyle {
  switch (status) {
    case 'circuit_open': return { bg: 'bg-orange-500', icon: '⚡', label: 'Mode dégradé' };
    case 'fallback':     return { bg: 'bg-blue-500',   icon: '○',  label: 'Polling' };
    case 'connecting':   return { bg: 'bg-yellow-500', icon: '◌',  label: 'Connexion…' };
    case 'error':        return { bg: 'bg-red-500',    icon: '✕',  label: 'Erreur' };
    default:             return { bg: 'bg-green-500',  icon: '●',  label: 'Online' };
  }
}

export function SyncStatusBadge({ className, sseState }: SyncStatusBadgeProps) {
  const [offlineState] = useOfflineSync();
  const { online, pendingCount, syncError, lastSyncAt } = offlineState;

  if (sseState) {
    const { bg, icon, label } = getBadgeStyle(sseState.status);
    const reconnectionInfo = sseState.metrics.reconnections > 0
      ? ` (${sseState.metrics.reconnections} reconex.)` : '';
    const lastEventInfo = sseState.metrics.lastEventAt
      ? ` · dernier event il y a ${Math.floor((Date.now() - sseState.metrics.lastEventAt) / 1000)}s`
      : '';
    return (
      <div className={`${bg} text-white px-3 py-1 rounded-full text-sm font-medium flex items-center gap-2 ${className || ''}`}>
        <span className="text-lg" aria-hidden="true">{icon}</span>
        <span>{label}{reconnectionInfo}</span>
        {lastEventInfo && <span className="text-xs opacity-75">{lastEventInfo}</span>}
      </div>
    );
  }

  // Fallback mode (App.tsx usage — no SSE state)
  const bg = syncError ? 'bg-red-500' : !online ? 'bg-yellow-500' : 'bg-green-500';
  const ic = syncError ? '⚠️' : !online ? '○' : '●';
  const lb = syncError ? 'Erreur sync' : !online ? 'Offline' : 'Online';
  const pendingText = pendingCount > 0 ? ` (${pendingCount} en attente)` : '';
  let lastSyncText = '';
  if (lastSyncAt && online) {
    const minutes = Math.floor((Date.now() - lastSyncAt) / 60000);
    lastSyncText = minutes < 1 ? 'Syncé il y a <1m' : `Syncé il y a ${minutes}m`;
  }

  return (
    <div className={`${bg} text-white px-3 py-1 rounded-full text-sm font-medium flex items-center gap-2 ${className || ''}`}>
      <span className="sr-only">{lb}</span>
      <span className="text-lg" aria-hidden="true">{ic}</span>
      <span>{lb}{pendingText}</span>
      {lastSyncText && (
        <span className="text-xs opacity-75 ml-1">{lastSyncText}</span>
      )}
    </div>
  );
}
