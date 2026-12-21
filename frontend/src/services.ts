export type Chat = { id: number; title: string; created_at: string };
export type Message = { id?: number; role: 'user' | 'assistant'; content: string; created_at?: string };
const API = (import.meta.env.VITE_API_URL || (import.meta.env.PROD ? '' : 'http://127.0.0.1:8000')).replace(/\/+$/, '');
const ownerId = (() => {
  const key = 'echo-owner-id';
  let id = localStorage.getItem(key);
  if (!id) { id = crypto.randomUUID(); localStorage.setItem(key, id); }
  return id;
})();
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API}${path}`, init);
  if (!res.ok) { const body = await res.json().catch(() => ({})); throw new Error(body.detail || `Request failed (${res.status})`); }
  return res.json();
}
export const api = {
  ownerId,
  chats: () => request<Chat[]>(`/api/conversations?owner_id=${encodeURIComponent(ownerId)}`),
  createChat: (title = 'New conversation') => request<Chat>('/api/conversations', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ owner_id: ownerId, title }) }),
  messages: (id: number) => request<Message[]>(`/api/conversations/${id}/messages?owner_id=${encodeURIComponent(ownerId)}`),
  send: (id: number, text: string) => request<{ reply: string; title: string }>(`/api/conversations/${id}/chat`, { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ owner_id: ownerId, text }) }),
  upload: async (id: number, file: File) => { const data = new FormData(); data.append('file', file); data.append('owner_id', ownerId); return request<{filename: string; message: string}>(`/api/conversations/${id}/upload`, { method: 'POST', body: data }); },
  deleteChat: (id: number) => request<{ok: boolean}>(`/api/conversations/${id}?owner_id=${encodeURIComponent(ownerId)}`, {method:'DELETE'}),
};
