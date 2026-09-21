
import React, { useState, useMemo, useEffect, useRef } from 'react';
import { User, Message } from '../types';
import { Send, User as UserIcon, MessageSquare, Search, ChevronLeft, Clock, Check, CheckCheck, Camera, Phone, X, PhoneOff, Mic, MicOff, AlertCircle } from 'lucide-react';

interface MessagingProps {
  currentUser: User;
  users: User[];
  messages: Message[];
  onSendMessage: (receiverId: string, content: string, type?: 'text' | 'image') => void;
  onMarkAsRead: (senderId: string) => void;
}

export const Messaging: React.FC<MessagingProps> = ({ currentUser, users, messages, onSendMessage, onMarkAsRead }) => {
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [messageInput, setMessageInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isCallActive, setIsCallActive] = useState(false);
  const [callTranscription, setCallTranscription] = useState('');

  const scrollRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Audio Call Logic Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const liveSessionRef = useRef<any>(null);

  const contacts = useMemo(() => {
    return users
      .filter(u => u.id !== currentUser.id)
      .map(u => {
        const userMessages = messages.filter(m => (m.senderId === u.id && m.receiverId === currentUser.id) || (m.senderId === currentUser.id && m.receiverId === u.id));
        const lastMessage = [...userMessages].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())[0];
        const unreadCount = messages.filter(m => m.senderId === u.id && m.receiverId === currentUser.id && !m.isRead).length;
        return { ...u, lastMessage, unreadCount };
      })
      .filter(u => u.fullName.toLowerCase().includes(searchTerm.toLowerCase()) || u.username.toLowerCase().includes(searchTerm.toLowerCase()))
      .sort((a, b) => {
        if (!a.lastMessage && !b.lastMessage) return 0;
        if (!a.lastMessage) return 1;
        if (!b.lastMessage) return -1;
        return new Date(b.lastMessage.timestamp).getTime() - new Date(a.lastMessage.timestamp).getTime();
      });
  }, [users, messages, currentUser.id, searchTerm]);

  const activeConversation = useMemo(() => {
    if (!selectedUserId) return [];
    return messages
      .filter(m => (m.senderId === selectedUserId && m.receiverId === currentUser.id) || (m.senderId === currentUser.id && m.receiverId === selectedUserId))
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
  }, [messages, selectedUserId, currentUser.id]);

  useEffect(() => {
    if (selectedUserId) onMarkAsRead(selectedUserId);
  }, [selectedUserId, messages.length]);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [activeConversation]);

  const handleSend = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!selectedUserId || !messageInput.trim()) return;
    onSendMessage(selectedUserId, messageInput.trim(), 'text');
    setMessageInput('');
  };

  const startCamera = async () => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("Votre navigateur ne supporte pas l'accès à la caméra.");
      return;
    }

    setIsCameraOpen(true);
    try {
      // Tentative avec la caméra arrière (mobile) ou par défaut
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } }
      });
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (err: any) {
      console.error("Camera error (environment):", err);
      // Fallback vers n'importe quelle caméra disponible
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true });
        if (videoRef.current) videoRef.current.srcObject = fallbackStream;
      } catch (fallbackErr: any) {
        console.error("Camera fallback error:", fallbackErr);
        alert("Caméra introuvable ou accès refusé. Vérifiez vos paramètres système.");
        setIsCameraOpen(false);
      }
    }
  };

  const stopCamera = () => {
    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
    }
    setIsCameraOpen(false);
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current && selectedUserId) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(video, 0, 0);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      onSendMessage(selectedUserId, dataUrl, 'image');
      stopCamera();
    }
  };

  // Audio Call Functions
  const startAudioCall = async () => {
    alert("Les appels audio IA sont désactivés en mode local (Indépendant de Google).");
  };

  const endAudioCall = () => {
    if (liveSessionRef.current) liveSessionRef.current.close();
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => { });
    }
    setIsCallActive(false);
    setCallTranscription('');
  };

  const selectedUser = users.find(u => u.id === selectedUserId);

  return (
    <div className="bg-white rounded-2xl shadow-xl border border-gray-100 flex h-[calc(100vh-10rem)] overflow-hidden relative">
      {/* Liste des contacts */}
      <div className={`w-full md:w-80 border-r border-gray-100 flex flex-col bg-gray-50/30 ${selectedUserId ? 'hidden md:flex' : 'flex'}`}>
        <div className="p-4 border-b border-gray-100 bg-white">
          <h2 className="text-lg font-black text-slate-900 uppercase tracking-tight flex items-center gap-2 mb-4">
            <MessageSquare className="h-5 w-5 text-blue-600" />
            Messagerie
          </h2>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Rechercher..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-gray-100 border-none rounded-xl text-xs focus:ring-2 focus:ring-blue-500 outline-none"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto custom-scrollbar">
          {contacts.map(contact => (
            <button
              key={contact.id}
              onClick={() => setSelectedUserId(contact.id)}
              className={`w-full p-4 flex items-center gap-3 transition-all border-b border-gray-50/50 ${selectedUserId === contact.id ? 'bg-blue-50' : 'hover:bg-white'}`}
            >
              <div className="relative">
                <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-bold shadow-sm ${selectedUserId === contact.id ? 'bg-blue-600' : 'bg-slate-400'}`}>
                  {contact.username.substring(0, 2).toUpperCase()}
                </div>
                {contact.unreadCount > 0 && (
                  <div className="absolute -top-1 -right-1 bg-red-600 text-white text-[10px] font-black w-5 h-5 rounded-full flex items-center justify-center border-2 border-white animate-bounce">
                    {contact.unreadCount}
                  </div>
                )}
              </div>
              <div className="flex-1 text-left min-w-0">
                <div className="flex justify-between items-baseline">
                  <span className="text-sm font-bold text-slate-900 truncate">{contact.fullName}</span>
                  {contact.lastMessage && <span className="text-[9px] text-slate-400 font-bold uppercase">{new Date(contact.lastMessage.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>}
                </div>
                <div className="flex items-center gap-1 mt-0.5">
                  <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md uppercase ${contact.role === 'warehouse' ? 'bg-green-100 text-green-700' : contact.role === 'admin' ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                    {contact.role}
                  </span>
                  {contact.lastMessage && (
                    <p className={`text-[11px] truncate ${contact.unreadCount > 0 ? 'text-slate-900 font-bold' : 'text-slate-400'}`}>
                      {contact.lastMessage.type === 'image' ? '📸 Photo' : contact.lastMessage.content}
                    </p>
                  )}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Fenêtre de chat */}
      <div className={`flex-1 flex flex-col bg-white ${!selectedUserId ? 'hidden md:flex' : 'flex'}`}>
        {selectedUser ? (
          <>
            <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10 shadow-sm">
              <div className="flex items-center gap-3">
                <button onClick={() => setSelectedUserId(null)} className="md:hidden p-2 text-slate-400 hover:text-slate-600 hover:bg-gray-100 rounded-full transition-colors">
                  <ChevronLeft className="h-6 w-6" />
                </button>
                <div className="w-10 h-10 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold shadow-md">
                  {selectedUser.username.substring(0, 2).toUpperCase()}
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-900 uppercase tracking-tight leading-none">{selectedUser.fullName}</h3>
                  <span className="text-[10px] font-bold text-blue-500 uppercase mt-1 inline-block">En ligne</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={startAudioCall}
                  className="p-2.5 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-xl transition-all active:scale-95"
                  title="Appel Audio"
                >
                  <Phone className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div ref={scrollRef} className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-50/50 custom-scrollbar">
              {activeConversation.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-400 gap-2 opacity-40">
                  <MessageSquare className="h-12 w-12" />
                  <p className="text-sm font-bold uppercase tracking-widest">Démarrer la discussion</p>
                </div>
              ) : (
                activeConversation.map((msg, idx) => {
                  const isMe = msg.senderId === currentUser.id;
                  const showDate = idx === 0 || new Date(msg.timestamp).toDateString() !== new Date(activeConversation[idx - 1].timestamp).toDateString();
                  return (
                    <React.Fragment key={msg.id}>
                      {showDate && (
                        <div className="flex justify-center my-6">
                          <span className="text-[9px] font-black uppercase text-slate-400 bg-white px-3 py-1 rounded-full border border-gray-100 shadow-sm">
                            {new Date(msg.timestamp).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
                          </span>
                        </div>
                      )}
                      <div className={`flex ${isMe ? 'justify-end' : 'justify-start'} animate-in slide-in-from-${isMe ? 'right' : 'left'}-4 duration-300`}>
                        <div className={`max-w-[75%] px-3 py-2 rounded-2xl shadow-sm relative group ${isMe ? 'bg-blue-600 text-white rounded-tr-none' : 'bg-white text-slate-800 border border-gray-100 rounded-tl-none'}`}>
                          {msg.type === 'image' ? (
                            <img src={msg.content} alt="Matière" className="rounded-lg max-w-full h-auto shadow-sm" />
                          ) : (
                            <p className="text-sm leading-relaxed">{msg.content}</p>
                          )}
                          <div className={`flex items-center gap-1 mt-1 justify-end ${isMe ? 'text-blue-100' : 'text-slate-400'}`}>
                            <span className="text-[9px] font-bold">{new Date(msg.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            {isMe && (msg.isRead ? <CheckCheck className="h-3 w-3" /> : <Check className="h-3 w-3 opacity-50" />)}
                          </div>
                        </div>
                      </div>
                    </React.Fragment>
                  );
                })
              )}
            </div>

            <div className="p-4 border-t border-gray-100 bg-white">
              <div className="flex gap-2 items-center">
                <button
                  onClick={startCamera}
                  className="p-3 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-2xl transition-all"
                  title="Prendre une photo"
                >
                  <Camera className="h-6 w-6" />
                </button>
                <form onSubmit={handleSend} className="flex-1 flex gap-2">
                  <input
                    type="text"
                    value={messageInput}
                    onChange={e => setMessageInput(e.target.value)}
                    placeholder="Tapez votre message..."
                    className="flex-1 bg-gray-50 border border-gray-100 rounded-2xl px-5 py-3 text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  />
                  <button
                    type="submit"
                    disabled={!messageInput.trim()}
                    className="bg-blue-600 hover:bg-blue-700 text-white p-3 rounded-2xl shadow-lg shadow-blue-100 transition-all active:scale-95 disabled:opacity-50"
                  >
                    <Send className="h-5 w-5" />
                  </button>
                </form>
              </div>
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-slate-400 gap-4">
            <div className="p-6 bg-slate-50 rounded-full">
              <MessageSquare className="h-16 w-16 opacity-10" />
            </div>
            <p className="text-sm font-black uppercase tracking-widest opacity-30">Sélectionnez une conversation</p>
          </div>
        )}
      </div>

      {/* Camera Modal Overlay */}
      {isCameraOpen && (
        <div className="fixed inset-0 z-[1000] bg-black flex flex-col items-center justify-center animate-in fade-in">
          <button onClick={stopCamera} className="absolute top-6 right-6 p-3 bg-white/10 hover:bg-white/20 rounded-full text-white transition-all">
            <X className="h-8 w-8" />
          </button>
          <div className="w-full max-w-2xl aspect-square overflow-hidden rounded-2xl bg-slate-900 border-4 border-white/10 shadow-2xl relative">
            <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
            <canvas ref={canvasRef} className="hidden" />
          </div>
          <div className="mt-12 flex gap-8">
            <button
              onClick={capturePhoto}
              className="w-20 h-20 bg-white rounded-full border-8 border-white/20 hover:scale-110 active:scale-90 transition-all shadow-2xl flex items-center justify-center"
            >
              <div className="w-12 h-12 bg-white rounded-full border-2 border-slate-900" />
            </button>
          </div>
        </div>
      )}

      {/* Audio Call Overlay */}
      {isCallActive && (
        <div className="fixed inset-0 z-[1001] bg-slate-950 flex flex-col items-center justify-between p-12 text-white animate-in slide-in-from-bottom-full duration-500">
          <div className="flex flex-col items-center gap-6 mt-12">
            <div className="relative">
              <div className="absolute inset-0 bg-blue-500/30 rounded-full blur-2xl animate-pulse" />
              <div className="w-40 h-40 rounded-full bg-blue-600 flex items-center justify-center text-6xl font-black shadow-2xl relative">
                {selectedUser?.username.substring(0, 2).toUpperCase()}
              </div>
            </div>
            <div className="text-center">
              <h2 className="text-3xl font-black uppercase tracking-tight">{selectedUser?.fullName}</h2>
              <p className="text-blue-400 font-bold uppercase tracking-widest text-sm mt-2 animate-pulse">Appel en cours...</p>
            </div>
          </div>

          <div className="max-w-2xl w-full bg-white/5 rounded-3xl p-8 backdrop-blur-md border border-white/10 shadow-2xl">
            <p className="text-xs font-black text-slate-500 uppercase mb-4 tracking-widest flex items-center gap-2">
              <MessageSquare className="h-3 w-3" /> Transcription en direct
            </p>
            <div className="h-32 overflow-y-auto text-sm leading-relaxed text-slate-300 italic custom-scrollbar">
              {callTranscription || "Connexion au microphone..."}
            </div>
          </div>

          <div className="flex gap-8 mb-12">
            <button onClick={endAudioCall} className="w-20 h-20 bg-red-600 hover:bg-red-700 rounded-full flex items-center justify-center shadow-2xl shadow-red-600/20 active:scale-90 transition-all">
              <PhoneOff className="h-10 w-10" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
