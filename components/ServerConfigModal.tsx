import React, { useState, useEffect } from 'react';
import { Server, X, AlertCircle, CheckCircle, RefreshCw } from 'lucide-react';

interface ServerConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (ip: string) => void;
}

// Port fixe pour le serveur backend
const DEFAULT_PORT = 8080;

export const ServerConfigModal: React.FC<ServerConfigModalProps> = ({ isOpen, onClose, onSave }) => {
  const [ip, setIp] = useState('');
  const [error, setError] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<'success' | 'error' | null>(null);

  // Charger IP sauvegardée
  useEffect(() => {
    const saved = localStorage.getItem('server_ip');
    if (saved) setIp(saved);
  }, []);

  if (!isOpen) return null;

  const testConnection = async (ipToTest: string) => {
    if (!ipToTest.trim()) return;
    setIsTesting(true);
    setTestResult(null);
    setError('');
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(`http://${ipToTest}:${DEFAULT_PORT}/api/health`, {
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (res.ok) {
        setTestResult('success');
      } else {
        setTestResult('error');
        setError(`Serveur répondu mais statut: ${res.status}`);
      }
    } catch {
      setTestResult('error');
      setError(`Impossible de se connecter à http://${ipToTest}:${DEFAULT_PORT}`);
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = () => {
    const trimmed = ip.trim();
    if (!trimmed) {
      setError('Veuillez entrer une adresse IP.');
      return;
    }
    localStorage.setItem('server_ip', trimmed);
    onSave(trimmed);
  };

  const handleTestAndSave = async () => {
    await testConnection(ip.trim());
    if (testResult === 'success') {
      handleSave();
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-100">
        <div className="bg-slate-900 p-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Server size={20} />
            <h2 className="text-lg font-bold">Configuration du serveur</h2>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>
        <div className="p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
              Adresse IP du serveur
            </label>
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={ip}
                onChange={(e) => setIp(e.target.value)}
                placeholder="ex: 192.168.1.100"
                className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 font-mono text-slate-800"
                autoFocus
              />
              <span className="text-slate-500 font-mono text-sm px-2">:{DEFAULT_PORT}</span>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Le port {DEFAULT_PORT} est utilisé automatiquement (fixe).
            </p>
          </div>

          {error && (
            <div className="p-3 bg-rose-50 text-rose-600 text-sm rounded-lg border border-rose-100 flex items-center gap-2">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {testResult === 'success' && (
            <div className="p-3 bg-emerald-50 text-emerald-600 text-sm rounded-lg border border-emerald-100 flex items-center gap-2">
              <CheckCircle size={16} />
              <span>Connexion réussie ! Le serveur est accessible.</span>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={handleTestAndSave}
              disabled={isTesting || !ip.trim()}
              className="flex-1 py-2 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isTesting ? (
                <>
                  <RefreshCw size={16} className="animate-spin" />
                  <span>Test...</span>
                </>
              ) : (
                <>
                  <CheckCircle size={16} />
                  <span>Tester & Sauvegarder</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={!ip.trim()}
              className="flex-1 py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-all disabled:opacity-50"
            >
              Sauvegarder
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
