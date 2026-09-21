import React, { useState, useEffect } from 'react';
import { X, Save, TestTube, Check, AlertCircle } from 'lucide-react';

interface ServerSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved?: () => void;
}

export const ServerSettingsModal: React.FC<ServerSettingsModalProps> = ({
  isOpen,
  onClose,
  onSaved,
}) => {
  const [serverIp, setServerIp] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<'success' | 'error' | null>(null);
  const [testMessage, setTestMessage] = useState('');

  useEffect(() => {
    if (isOpen) {
      const savedIp = localStorage.getItem('server_ip') || '';
      setServerIp(savedIp);
      setTestResult(null);
      setTestMessage('');
    }
  }, [isOpen]);

  const testConnection = async () => {
    if (!serverIp.trim()) {
      setTestResult('error');
      setTestMessage('Veuillez saisir une adresse IP.');
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    setTestMessage('Test de connexion...');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);

    try {
      const res = await fetch(`http://${serverIp}:8080/api/health`, {
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
      });

      if (res.ok) {
        const data = await res.json();
        setTestResult('success');
        setTestMessage(`Connecté ! Status: ${data.status}`);
      } else {
        setTestResult('error');
        setTestMessage(`Erreur ${res.status}: ${res.statusText}`);
      }
    } catch (err: any) {
      setTestResult('error');
      if (err.name === 'AbortError') {
        setTestMessage('Timeout — serveur inaccessible (5s)');
      } else {
        setTestMessage(`Erreur: ${err.message || 'Connexion refusée'}`);
      }
    } finally {
      clearTimeout(timeoutId);
      setIsTesting(false);
    }
  };

  const saveSettings = () => {
    if (!serverIp.trim()) return;
    localStorage.setItem('server_ip', serverIp.trim());
    localStorage.removeItem('server_port'); // port fixe 8080
    onSaved?.();
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[100] p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-slate-100">
        {/* Header */}
        <div className="bg-slate-900 px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
              <AlertCircle size={18} className="text-white" />
            </div>
            <div>
              <h2 className="text-lg font-bold">Paramètres serveur</h2>
              <p className="text-slate-300 text-sm">Configurer l'IP du serveur de réception</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-slate-700 rounded-lg transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* IP Input */}
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase mb-1">
              Adresse IP serveur
            </label>
            <div className="relative">
              <input
                type="text"
                value={serverIp}
                onChange={(e) => setServerIp(e.target.value)}
                placeholder="10.0.0.188"
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 transition-all font-mono text-slate-800"
                autoFocus
              />
              <div className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 text-sm pointer-events-none">
                :8080
              </div>
            </div>
            <p className="text-xs text-slate-400 mt-1">Port 8080 (fixe)</p>
          </div>

          {/* Test Result */}
          {testResult && (
            <div
              className={`p-3 rounded-lg text-sm flex items-center gap-2 ${
                testResult === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}
            >
              {testResult === 'success' ? (
                <Check size={16} />
              ) : (
                <AlertCircle size={16} />
              )}
              {testMessage}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex gap-3">
          <button
            onClick={testConnection}
            disabled={isTesting || !serverIp.trim()}
            className="flex-1 py-2 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium transition-all flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isTesting ? (
              <span>Test en cours...</span>
            ) : (
              <>
                <TestTube size={16} />
                <span>Tester</span>
              </>
            )}
          </button>
          <button
            onClick={saveSettings}
            disabled={!testResult}
            className="flex-1 py-2 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            <Save size={16} />
            <span>Enregistrer</span>
          </button>
        </div>
      </div>
    </div>
  );
};
