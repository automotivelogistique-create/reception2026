import React, { useState } from 'react';
import { User, UserRole } from '../types';
import { Users, UserPlus, Trash2, KeyRound, Save, X } from 'lucide-react';

interface UserManagementProps {
  users: User[];
  onAddUser: (user: Omit<User, 'id'>) => void;
  onDeleteUser: (id: string) => void;
  onResetPassword: (id: string, newPass: string) => void;
  currentUser: User;
}

export const UserManagement: React.FC<UserManagementProps> = ({ users, onAddUser, onDeleteUser, onResetPassword, currentUser }) => {
  const [isAddMode, setIsAddMode] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', fullName: '', password: '', role: 'warehouse' as UserRole });
  
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const handleAddSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      onAddUser(newUser);
      setIsAddMode(false);
      setNewUser({ username: '', fullName: '', password: '', role: 'warehouse' });
  };

  const handleResetSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      if (resetUserId) {
          onResetPassword(resetUserId, newPassword);
          setResetUserId(null);
          setNewPassword('');
          alert("Mot de passe mis à jour.");
      }
  };

  return (
    <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden mt-6">
       <div className="p-6 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
            <h3 className="font-bold text-gray-800 flex items-center gap-2">
                <Users className="h-5 w-5 text-green-600" />
                Comptes Utilisateurs
            </h3>
            <button 
                onClick={() => setIsAddMode(true)}
                className="flex items-center gap-2 px-3 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-medium transition-colors shadow-sm"
            >
                <UserPlus className="h-4 w-4" />
                Nouveau
            </button>
       </div>

       {isAddMode && (
           <div className="p-4 bg-green-50 border-b border-green-100 animate-in slide-in-from-top-2">
               <form onSubmit={handleAddSubmit} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
                   <div className="md:col-span-1">
                       <label className="text-xs font-bold text-green-800 uppercase">Identifiant</label>
                       <input required type="text" placeholder="jdupont" className="w-full mt-1 px-3 py-2 text-sm border border-green-200 rounded-md outline-none focus:ring-2 focus:ring-green-500" 
                         value={newUser.username} onChange={e => setNewUser({...newUser, username: e.target.value})} />
                   </div>
                   <div className="md:col-span-1">
                       <label className="text-xs font-bold text-green-800 uppercase">Nom Complet</label>
                       <input required type="text" placeholder="Jean Dupont" className="w-full mt-1 px-3 py-2 text-sm border border-green-200 rounded-md outline-none focus:ring-2 focus:ring-green-500" 
                         value={newUser.fullName} onChange={e => setNewUser({...newUser, fullName: e.target.value})} />
                   </div>
                   <div className="md:col-span-1">
                       <label className="text-xs font-bold text-green-800 uppercase">Rôle</label>
                       <select className="w-full mt-1 px-3 py-2 text-sm border border-green-200 rounded-md outline-none focus:ring-2 focus:ring-green-500 bg-white"
                         value={newUser.role} onChange={e => setNewUser({...newUser, role: e.target.value as UserRole})}>
                           <option value="warehouse">Magasinier</option>
                           <option value="supervisor">Superviseur</option>
                           <option value="admin">Administrateur</option>
                           <option value="portal">Portail (Consultation)</option>
                       </select>
                   </div>
                   <div className="md:col-span-1">
                       <label className="text-xs font-bold text-green-800 uppercase">Mot de passe</label>
                       <input required type="text" placeholder="Secret123" className="w-full mt-1 px-3 py-2 text-sm border border-green-200 rounded-md outline-none focus:ring-2 focus:ring-green-500" 
                         value={newUser.password} onChange={e => setNewUser({...newUser, password: e.target.value})} />
                   </div>
                   <div className="md:col-span-1 flex gap-2">
                       <button type="submit" className="flex-1 bg-green-600 text-white py-2 rounded-md hover:bg-green-700 font-bold text-sm">Ajouter</button>
                       <button type="button" onClick={() => setIsAddMode(false)} className="px-3 bg-white border border-gray-300 text-gray-500 rounded-md hover:bg-gray-100"><X className="h-4 w-4" /></button>
                   </div>
               </form>
           </div>
       )}

       <div className="overflow-x-auto">
           <table className="w-full text-left border-collapse">
               <thead>
                   <tr className="bg-white border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                       <th className="px-6 py-3">Utilisateur</th>
                       <th className="px-6 py-3">Rôle</th>
                       <th className="px-6 py-3 text-right">Actions</th>
                   </tr>
               </thead>
               <tbody className="divide-y divide-gray-100">
                   {users.map(user => (
                       <tr key={user.id} className="hover:bg-gray-50 transition-colors">
                           <td className="px-6 py-3">
                               <div className="font-bold text-gray-900">{user.fullName}</div>
                               <div className="text-xs text-gray-500">@{user.username}</div>
                           </td>
                           <td className="px-6 py-3">
                               <span className={`px-2 py-1 rounded text-xs font-bold uppercase 
                                   ${user.role === 'admin' ? 'bg-purple-100 text-purple-700' : 
                                     user.role === 'supervisor' ? 'bg-blue-100 text-blue-700' : 
                                     user.role === 'portal' ? 'bg-gray-100 text-gray-700' : 'bg-green-100 text-green-700'}`}>
                                   {user.role === 'warehouse' ? 'Magasinier' : user.role === 'supervisor' ? 'Superviseur' : user.role === 'portal' ? 'Portail' : 'Admin'}
                               </span>
                           </td>
                           <td className="px-6 py-3 text-right flex justify-end gap-2 items-center">
                               {resetUserId === user.id ? (
                                   <form onSubmit={handleResetSubmit} className="flex items-center gap-2 animate-in fade-in slide-in-from-right-2">
                                       <input 
                                         type="text" 
                                         placeholder="Nouveau mot de passe" 
                                         className="px-2 py-1 border border-blue-300 rounded text-xs w-32 focus:ring-2 focus:ring-blue-500 outline-none"
                                         value={newPassword}
                                         onChange={e => setNewPassword(e.target.value)}
                                         autoFocus
                                       />
                                       <button type="submit" className="p-1 bg-blue-600 text-white rounded hover:bg-blue-700"><Save className="h-3 w-3" /></button>
                                       <button type="button" onClick={() => setResetUserId(null)} className="p-1 text-gray-400 hover:text-gray-600"><X className="h-3 w-3" /></button>
                                   </form>
                               ) : (
                                   <button 
                                      onClick={() => setResetUserId(user.id)}
                                      className="text-gray-400 hover:text-blue-600 p-1 rounded hover:bg-blue-50 transition-colors" 
                                      title="Réinitialiser mot de passe"
                                   >
                                       <KeyRound className="h-4 w-4" />
                                   </button>
                               )}

                               {user.username !== 'admin' && user.id !== currentUser.id && (
                                   <button 
                                      type="button"
                                      onClick={(e) => { 
                                          e.preventDefault();
                                          e.stopPropagation();
                                          if(confirm("Confirmer la suppression de cet utilisateur ?")) {
                                              onDeleteUser(user.id);
                                          }
                                      }}
                                      className="text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 p-1.5 rounded transition-colors cursor-pointer shadow-sm border border-red-100"
                                      title="Supprimer le compte"
                                   >
                                       <Trash2 className="h-4 w-4" />
                                   </button>
                               )}
                           </td>
                       </tr>
                   ))}
               </tbody>
           </table>
       </div>
    </div>
  );
};