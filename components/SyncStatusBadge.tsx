// Composant d'indicateur visuel de statut de synchronisation
// Affiche un badge compact dans le header global montrant l'état de connexion et le nombre d'opérations en attente

import React from 'react';
import { useOfflineSync } from '../hooks/useOfflineSync';

interface SyncStatusBadgeProps {
  className?: string;
}

export function SyncStatusBadge({ className }: SyncStatusBadgeProps) {
  const [state] = useOfflineSync();
  const { online, pendingCount, syncError, lastSyncAt } = state;

  const bgColor = syncError ? 'bg-red-500' : !online ? 'bg-yellow-500' : 'bg-green-500';
  const icon = syncError ? '⚠️' : !online ? '○' : '●';
  const label = syncError ? 'Erreur sync' : !online ? 'Offline' : 'Online';
  const pendingText = pendingCount > 0 ? ` (${pendingCount} en attente)` : '';
  let lastSyncText = '';
  if (lastSyncAt && online) {
    const minutes = Math.floor((Date.now() - lastSyncAt) / 60000);
    lastSyncText = minutes < 1 ? 'Syncé il y a <1m' : `Syncé il y a ${minutes}m`;
  }

  return (
    <div className={`${bgColor} text-white px-3 py-1 rounded-full text-sm font-medium flex items-center gap-2 ${className || ''}`}>
      <span className="sr-only">{label}</span>
      <span className="text-lg" aria-hidden="true">{icon}</span>
      <span>{label}{pendingText}</span>
      {lastSyncText && (
        <span className="text-xs opacity-75 ml-1">{lastSyncText}</span>
      )}
    </div>
  );
}
