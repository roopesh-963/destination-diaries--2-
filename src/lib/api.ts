import type {
  Comment,
  Conversation,
  DirectMessage,
  FollowActionResponse,
  Post,
  PostLikeResponse,
  User,
} from '../types';

const rawApiBase = import.meta.env.VITE_API_BASE_URL as string | undefined;
export const API_BASE_URL = (rawApiBase?.trim() || 'http://127.0.0.1:8000').replace(/\/+$/, '');
export const WS_BASE_URL = API_BASE_URL.startsWith('https://')
  ? API_BASE_URL.replace('https://', 'wss://')
  : API_BASE_URL.replace('http://', 'ws://');

class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const normalizeApiErrorDetail = (detail: unknown): string => {
  if (typeof detail === 'string' && detail.trim()) {
    return detail;
  }

  if (Array.isArray(detail)) {
    const messages = detail
      .map((item) => normalizeApiErrorDetail(item))
      .filter(Boolean);
    return messages.join(', ');
  }

  if (detail && typeof detail === 'object') {
    const record = detail as Record<string, unknown>;

    if (typeof record.msg === 'string' && record.msg.trim()) {
      const location = Array.isArray(record.loc)
        ? record.loc.map((part) => String(part)).join('.')
        : '';
      return location ? `${location}: ${record.msg}` : record.msg;
    }

    if (typeof record.detail === 'string' && record.detail.trim()) {
      return record.detail;
    }

    if (typeof record.message === 'string' && record.message.trim()) {
      return record.message;
    }
  }

  return '';
};

const buildQuery = (params: Record<string, string | number | undefined | null>) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') {
      query.set(key, String(value));
    }
  });
  const asString = query.toString();
  return asString ? `?${asString}` : '';
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  const text = await response.text();
  let data: unknown = null;

  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text || null;
  }

  if (!response.ok) {
    const detail =
      normalizeApiErrorDetail((data as { detail?: unknown } | null)?.detail) ||
      normalizeApiErrorDetail((data as { message?: unknown } | null)?.message) ||
      (typeof data === 'string' && data.trim()) ||
      'Request failed';
    throw new ApiError(response.status, detail);
  }

  return data as T;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export const api = {
  getUsers: (viewerId?: string) =>
    request<User[]>(`/api/users${buildQuery({ viewerId })}`),

  getUser: (userId: string, viewerId?: string) =>
    request<User>(`/api/users/${userId}${buildQuery({ viewerId })}`),

  login: (email: string, password: string) =>
    request<AuthResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (username: string, email: string, password: string) =>
    request<AuthResponse>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password }),
    }),

  updateUser: (userId: string, payload: Partial<User>, viewerId?: string) =>
    request<User>(`/api/users/${userId}${buildQuery({ viewerId })}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getPosts: (params: {
    type?: 'image' | 'video' | 'blog';
    userId?: string;
    viewerId?: string;
    limit?: number;
    offset?: number;
  }) =>
    request<Post[]>(`/api/posts${buildQuery(params)}`),

  getPost: (postId: string, viewerId?: string) =>
    request<Post>(`/api/posts/${postId}${buildQuery({ viewerId })}`),

  createPost: (payload: {
    userId: string;
    type: 'image' | 'video' | 'blog';
    content: string;
    title?: string;
    caption?: string;
    tags: string[];
    thumbnail?: string;
  }) =>
    request<Post>('/api/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  likePost: (postId: string, userId: string) =>
    request<PostLikeResponse>(`/api/posts/${postId}/likes`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),

  unlikePost: (postId: string, userId: string) =>
    request<PostLikeResponse>(`/api/posts/${postId}/likes/${userId}`, {
      method: 'DELETE',
    }),

  getComments: (postId: string) =>
    request<Comment[]>(`/api/posts/${postId}/comments`),

  createComment: (postId: string, payload: { userId: string; text: string }) =>
    request<Comment>(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  followUser: (targetUserId: string, userId: string) =>
    request<FollowActionResponse>(`/api/users/${targetUserId}/follow`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),

  unfollowUser: (targetUserId: string, userId: string) =>
    request<FollowActionResponse>(`/api/users/${targetUserId}/follow/${userId}`, {
      method: 'DELETE',
    }),

  getConversations: (userId: string) =>
    request<Conversation[]>(`/api/messages/conversations${buildQuery({ userId })}`),

  createConversation: (payload: { userId: string; targetUserId: string; initialText?: string }) =>
    request<Conversation>('/api/messages/conversations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getMessages: (conversationId: string, userId: string, limit = 300) =>
    request<DirectMessage[]>(
      `/api/messages/conversations/${conversationId}/messages${buildQuery({ userId, limit })}`,
    ),

  sendMessage: (conversationId: string, payload: { userId: string; text: string }) =>
    request<DirectMessage>(`/api/messages/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  markConversationRead: (conversationId: string, userId: string) =>
    request<Conversation>(`/api/messages/conversations/${conversationId}/read`, {
      method: 'POST',
      body: JSON.stringify({ userId }),
    }),
};

export const getApiErrorMessage = (error: unknown) => {
  if (error instanceof Error) {
    return error.message;
  }
  return 'Unexpected error';
};
