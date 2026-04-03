import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { MessageCircle, Search, Send, Plus, Phone, Video, MoreHorizontal } from 'lucide-react';
import type { Conversation, DirectMessage, User } from '../types';
import { WS_BASE_URL, api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';

const timeAgo = (iso: string) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return date.toLocaleDateString();
};

const sortConversations = (items: Conversation[]) =>
  [...items].sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));

const upsertConversation = (items: Conversation[], conversation: Conversation) =>
  sortConversations([conversation, ...items.filter((item) => item.id !== conversation.id)]);

const upsertMessage = (items: DirectMessage[], message: DirectMessage) => {
  if (items.some((item) => item.id === message.id)) {
    return items;
  }
  return [...items, message].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
};

export const MessagesPage = () => {
  const { user, users } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<string>('');
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [messageText, setMessageText] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [newChatSearch, setNewChatSearch] = useState('');
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const selectedConversationIdRef = useRef<string>('');

  useEffect(() => {
    selectedConversationIdRef.current = selectedConversationId;
  }, [selectedConversationId]);

  const selectedConversation = conversations.find((conversation) => conversation.id === selectedConversationId);

  const loadConversations = async (keepSelection = true) => {
    if (!user) return;
    setLoadingConversations(true);
    try {
      const data = sortConversations(await api.getConversations(user.id));
      setConversations(data);
      if (data.length > 0) {
        if (
          keepSelection &&
          selectedConversationIdRef.current &&
          data.some((item) => item.id === selectedConversationIdRef.current)
        ) {
          return;
        }
        setSelectedConversationId(data[0].id);
      } else {
        setSelectedConversationId('');
        setMessages([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load conversations');
    } finally {
      setLoadingConversations(false);
    }
  };

  const loadMessages = async (conversationId: string) => {
    if (!user) return;
    setLoadingMessages(true);
    try {
      const data = await api.getMessages(conversationId, user.id);
      setMessages(data);
      const updatedConversation = await api.markConversationRead(conversationId, user.id);
      setConversations((prev) => upsertConversation(prev, updatedConversation));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load messages');
    } finally {
      setLoadingMessages(false);
    }
  };

  useEffect(() => {
    if (!user) return;
    void loadConversations(false);
  }, [user?.id]);

  useEffect(() => {
    if (!selectedConversationId || !user) return;
    void loadMessages(selectedConversationId);
  }, [selectedConversationId, user?.id]);

  useEffect(() => {
    if (!user) return;
    const socket = new WebSocket(`${WS_BASE_URL}/ws/messages/${user.id}`);
    socketRef.current = socket;

    socket.onopen = () => {
      setSocketConnected(true);
    };

    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as {
          type?: string;
          conversation?: Conversation;
          message?: DirectMessage;
          conversationId?: string;
        };
        if (!payload.type) return;

        if (payload.conversation) {
          setConversations((prev) => upsertConversation(prev, payload.conversation as Conversation));
        }

        if (
          payload.type === 'message:new' &&
          payload.message &&
          payload.conversationId &&
          payload.conversationId === selectedConversationIdRef.current
        ) {
          setMessages((prev) => upsertMessage(prev, payload.message as DirectMessage));
        }
      } catch {
        // Ignore malformed websocket payloads.
      }
    };

    socket.onerror = () => {
      setSocketConnected(false);
    };

    socket.onclose = () => {
      setSocketConnected(false);
    };

    return () => {
      setSocketConnected(false);
      socketRef.current = null;
      socket.close();
    };
  }, [user?.id]);

  const filteredConversations = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return conversations;
    return conversations.filter((conversation) => {
      const username = conversation.otherUser.username.toLowerCase();
      const message = conversation.lastMessage.toLowerCase();
      return username.includes(query) || message.includes(query);
    });
  }, [conversations, searchTerm]);

  const startableUsers: User[] = useMemo(() => {
    if (!user) return [];
    const query = newChatSearch.trim().toLowerCase();
    const existingWith = new Set(conversations.map((conversation) => conversation.otherUser.id));
    return users
      .filter((entry) => entry.id !== user.id)
      .filter((entry) => (query ? entry.username.toLowerCase().includes(query) : true))
      .sort((a, b) => {
        const aExisting = existingWith.has(a.id) ? 0 : 1;
        const bExisting = existingWith.has(b.id) ? 0 : 1;
        if (aExisting !== bExisting) return aExisting - bExisting;
        return a.username.localeCompare(b.username);
      })
      .slice(0, 12);
  }, [users, user?.id, conversations, newChatSearch]);

  const handleStartConversation = async (targetUserId: string) => {
    if (!user) return;
    setError('');
    try {
      const created = await api.createConversation({ userId: user.id, targetUserId });
      setConversations((prev) => upsertConversation(prev, created));
      setSelectedConversationId(created.id);
      setNewChatOpen(false);
      setNewChatSearch('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create conversation');
    }
  };

  const sendCurrentMessage = async () => {
    if (!user || !selectedConversationId || !selectedConversation || !messageText.trim()) return;
    setSending(true);
    setError('');
    try {
      const sent = await api.sendMessage(selectedConversationId, { userId: user.id, text: messageText.trim() });
      setMessages((prev) => upsertMessage(prev, sent));
      setMessageText('');
      setConversations((prev) =>
        upsertConversation(prev, {
          ...(prev.find((conversation) => conversation.id === selectedConversationId) || selectedConversation),
          lastMessage: sent.text,
          lastMessageAt: sent.createdAt,
          lastMessageSenderId: sent.senderId,
          unreadCount: 0,
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message');
    } finally {
      setSending(false);
    }
  };

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    await sendCurrentMessage();
  };

  if (!user) {
    return (
      <div className="pt-28 px-4">
        <div className="max-w-xl mx-auto glass rounded-3xl p-8 text-center">
          <p className="text-white/70 mb-4">Login to access direct messages.</p>
          <Link to="/login" className="inline-block bg-indigo-600 hover:bg-indigo-500 px-5 py-2.5 rounded-xl font-bold text-sm">
            Go to Login
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-24 pb-12 px-4 min-h-screen">
      <div className="max-w-7xl mx-auto h-[calc(100vh-8rem)] glass rounded-[32px] overflow-hidden border border-white/10">
        <div className="grid grid-cols-1 md:grid-cols-3 h-full">
          <aside className="md:col-span-1 border-r border-white/10 flex flex-col">
            <div className="p-5 border-b border-white/10">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <MessageCircle size={18} />
                  Messages
                </h2>
                <div className="flex items-center gap-2">
                  <span className={`text-[10px] uppercase tracking-widest ${socketConnected ? 'text-emerald-400' : 'text-white/40'}`}>
                    {socketConnected ? 'Live' : 'Offline'}
                  </span>
                  <button
                    onClick={() => setNewChatOpen(true)}
                    className="w-9 h-9 rounded-xl glass hover:bg-white/10 flex items-center justify-center"
                  >
                    <Plus size={18} />
                  </button>
                </div>
              </div>
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
                <input
                  value={searchTerm}
                  onChange={(event) => setSearchTerm(event.target.value)}
                  placeholder="Search chats"
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-500/50"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {loadingConversations && (
                <p className="text-xs text-white/40 px-5 py-4">Loading conversations...</p>
              )}
              {!loadingConversations && filteredConversations.length === 0 && (
                <p className="text-xs text-white/40 px-5 py-4">No conversations yet.</p>
              )}
              {filteredConversations.map((conversation) => (
                <button
                  key={conversation.id}
                  onClick={() => setSelectedConversationId(conversation.id)}
                  className={`w-full text-left px-5 py-4 border-b border-white/5 hover:bg-white/5 transition-colors ${
                    selectedConversationId === conversation.id ? 'bg-white/10' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <img src={conversation.otherUser.avatar} className="w-11 h-11 rounded-full border border-white/10" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-sm truncate">{conversation.otherUser.username}</p>
                        <span className="text-[10px] text-white/40 whitespace-nowrap">{timeAgo(conversation.lastMessageAt)}</span>
                      </div>
                      <p className="text-xs text-white/60 truncate mt-0.5">{conversation.lastMessage || 'No messages yet'}</p>
                    </div>
                    {conversation.unreadCount > 0 && (
                      <span className="min-w-5 h-5 px-1 bg-indigo-600 rounded-full text-[10px] font-bold flex items-center justify-center">
                        {conversation.unreadCount}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </aside>

          <section className="md:col-span-2 flex flex-col">
            {selectedConversation ? (
              <>
                <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <img src={selectedConversation.otherUser.avatar} className="w-10 h-10 rounded-full border border-white/10" />
                    <div>
                      <p className="font-bold text-sm">{selectedConversation.otherUser.username}</p>
                      <p className="text-xs text-white/40">{selectedConversation.otherUser.status}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-white/60">
                    <button className="w-9 h-9 rounded-xl glass hover:bg-white/10 flex items-center justify-center">
                      <Phone size={16} />
                    </button>
                    <button className="w-9 h-9 rounded-xl glass hover:bg-white/10 flex items-center justify-center">
                      <Video size={16} />
                    </button>
                    <button className="w-9 h-9 rounded-xl glass hover:bg-white/10 flex items-center justify-center">
                      <MoreHorizontal size={16} />
                    </button>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto px-6 py-5 space-y-3 bg-gradient-to-b from-white/[0.02] to-transparent">
                  {loadingMessages && <p className="text-xs text-white/40">Loading messages...</p>}
                  {!loadingMessages && messages.length === 0 && (
                    <p className="text-xs text-white/40">No messages yet. Send the first message.</p>
                  )}
                  {messages.map((message) => (
                    <motion.div
                      key={message.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`flex ${message.isOwn ? 'justify-end' : 'justify-start'}`}
                    >
                      <div className={`max-w-[75%] rounded-2xl px-4 py-2.5 ${message.isOwn ? 'bg-indigo-600 text-white' : 'glass text-white/90'}`}>
                        {!message.isOwn && <p className="text-[10px] text-white/50 mb-1">{message.senderUsername}</p>}
                        <p className="text-sm whitespace-pre-wrap break-words">{message.text}</p>
                        <p className={`text-[10px] mt-1 ${message.isOwn ? 'text-indigo-200' : 'text-white/40'}`}>{timeAgo(message.createdAt)}</p>
                      </div>
                    </motion.div>
                  ))}
                </div>

                <form onSubmit={handleSend} className="px-5 py-4 border-t border-white/10">
                  <div className="flex items-end gap-3">
                    <textarea
                      value={messageText}
                      onChange={(event) => setMessageText(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' && !event.shiftKey) {
                          event.preventDefault();
                          if (!sending) {
                            void sendCurrentMessage();
                          }
                        }
                      }}
                      rows={1}
                      placeholder="Message..."
                      className="flex-1 resize-none bg-white/5 border border-white/10 rounded-2xl px-4 py-3 text-sm outline-none focus:border-indigo-500/50"
                    />
                    <button
                      type="submit"
                      disabled={sending || !messageText.trim()}
                      className="h-11 px-4 rounded-2xl bg-indigo-600 disabled:bg-indigo-900/40 disabled:text-white/50 hover:bg-indigo-500 transition-all flex items-center gap-2 text-sm font-bold"
                    >
                      <Send size={15} />
                      Send
                    </button>
                  </div>
                </form>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-white/40 text-sm px-6 text-center">
                Pick a conversation from the left or start a new chat.
              </div>
            )}
          </section>
        </div>
      </div>

      {newChatOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/70" onClick={() => setNewChatOpen(false)} />
          <div className="relative w-full max-w-lg glass rounded-3xl border border-white/10 max-h-[80vh] overflow-hidden">
            <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-bold">Start New Chat</h3>
              <button onClick={() => setNewChatOpen(false)} className="text-xs text-white/60 hover:text-white">Close</button>
            </div>
            <div className="p-5 border-b border-white/10">
              <div className="relative">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40" />
                <input
                  value={newChatSearch}
                  onChange={(event) => setNewChatSearch(event.target.value)}
                  placeholder="Search user"
                  className="w-full bg-white/5 border border-white/10 rounded-xl py-2.5 pl-9 pr-3 text-sm outline-none focus:border-indigo-500/50"
                />
              </div>
            </div>
            <div className="max-h-[50vh] overflow-y-auto">
              {startableUsers.map((candidate) => (
                <button
                  key={candidate.id}
                  onClick={() => void handleStartConversation(candidate.id)}
                  className="w-full text-left px-5 py-3 border-b border-white/5 hover:bg-white/5 flex items-center gap-3"
                >
                  <img src={candidate.avatar} className="w-10 h-10 rounded-full border border-white/10" />
                  <div>
                    <p className="font-bold text-sm">{candidate.username}</p>
                    <p className="text-xs text-white/40">{candidate.status}</p>
                  </div>
                </button>
              ))}
              {startableUsers.length === 0 && (
                <p className="px-5 py-6 text-sm text-white/40">No users found.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="fixed bottom-5 right-5 glass px-4 py-3 rounded-xl border border-red-500/30 text-red-300 text-xs max-w-xs">
          {error}
        </div>
      )}
    </div>
  );
};
