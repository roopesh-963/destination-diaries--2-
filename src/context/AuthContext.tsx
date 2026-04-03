import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { Comment, Post, User } from '../types';
import { api } from '../lib/api';

const STORAGE_USER_KEY = 'dd_user';

interface CreatePostInput {
  type: 'image' | 'video' | 'blog';
  content: string;
  title?: string;
  caption?: string;
  tags: string[];
  thumbnail?: string;
}

interface AuthContextType {
  user: User | null;
  users: User[];
  posts: Post[];
  loading: boolean;
  authLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (username: string, email: string, password: string) => Promise<void>;
  logout: () => void;
  updateUser: (data: Partial<User>) => Promise<void>;
  addPost: (post: CreatePostInput) => Promise<void>;
  refreshPosts: () => Promise<void>;
  refreshUsers: () => Promise<void>;
  getComments: (postId: string) => Promise<Comment[]>;
  addComment: (postId: string, text: string) => Promise<Comment>;
  toggleLike: (postId: string) => Promise<void>;
  toggleFollow: (targetUserId: string) => Promise<void>;
  getUserById: (id: string) => User | undefined;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const persistUser = (user: User | null) => {
  if (!user) {
    localStorage.removeItem(STORAGE_USER_KEY);
    return;
  }
  localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(user));
};

const readStoredUser = (): User | null => {
  const stored = localStorage.getItem(STORAGE_USER_KEY);
  if (!stored) return null;
  try {
    return JSON.parse(stored) as User;
  } catch {
    localStorage.removeItem(STORAGE_USER_KEY);
    return null;
  }
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);

  const loadPosts = async (viewerId?: string) => {
    const data = await api.getPosts({ viewerId, limit: 100, offset: 0 });
    setPosts(data);
  };

  const loadUsers = async (viewerId?: string) => {
    const data = await api.getUsers(viewerId);
    setUsers(data);
  };

  const refreshPosts = async () => {
    await loadPosts(user?.id);
  };

  const refreshUsers = async () => {
    await loadUsers(user?.id);
  };

  useEffect(() => {
    const bootstrap = async () => {
      setLoading(true);
      const storedUser = readStoredUser();
      if (storedUser) {
        setUser(storedUser);
      }

      try {
        const viewerId = storedUser?.id;
        const [postsData, usersData] = await Promise.all([
          api.getPosts({ viewerId, limit: 100, offset: 0 }),
          api.getUsers(viewerId),
        ]);
        setPosts(postsData);
        setUsers(usersData);

        if (viewerId) {
          const freshUser = await api.getUser(viewerId, viewerId);
          setUser(freshUser);
          persistUser(freshUser);
        }
      } catch {
        setPosts([]);
        setUsers([]);
        setUser(null);
        persistUser(null);
      } finally {
        setLoading(false);
      }
    };

    bootstrap();
  }, []);

  const login = async (email: string, password: string) => {
    setAuthLoading(true);
    try {
      const response = await api.login(email, password);
      setUser(response.user);
      persistUser(response.user);

      const [postsData, usersData] = await Promise.all([
        api.getPosts({ viewerId: response.user.id, limit: 100, offset: 0 }),
        api.getUsers(response.user.id),
      ]);
      setPosts(postsData);
      setUsers(usersData);
    } finally {
      setAuthLoading(false);
    }
  };

  const register = async (username: string, email: string, password: string) => {
    setAuthLoading(true);
    try {
      const response = await api.register(username, email, password);
      setUser(response.user);
      persistUser(response.user);

      const [postsData, usersData] = await Promise.all([
        api.getPosts({ viewerId: response.user.id, limit: 100, offset: 0 }),
        api.getUsers(response.user.id),
      ]);
      setPosts(postsData);
      setUsers(usersData);
    } finally {
      setAuthLoading(false);
    }
  };

  const logout = () => {
    setUser(null);
    persistUser(null);
    void Promise.all([loadPosts(undefined), loadUsers(undefined)]);
  };

  const updateUser = async (data: Partial<User>) => {
    if (!user) return;

    const updated = await api.updateUser(user.id, data, user.id);
    setUser(updated);
    persistUser(updated);
    setUsers((prev) => prev.map((entry) => (entry.id === updated.id ? updated : entry)));
    setPosts((prev) =>
      prev.map((post) =>
        post.userId === updated.id
          ? {
              ...post,
              username: updated.username,
              userAvatar: updated.avatar,
            }
          : post,
      ),
    );
  };

  const addPost = async (post: CreatePostInput) => {
    if (!user) return;
    const created = await api.createPost({
      ...post,
      userId: user.id,
    });
    setPosts((prev) => [created, ...prev]);
  };

  const getComments = async (postId: string) => {
    return api.getComments(postId);
  };

  const addComment = async (postId: string, text: string) => {
    if (!user) {
      throw new Error('Please login to comment');
    }

    const comment = await api.createComment(postId, {
      userId: user.id,
      text,
    });
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              comments: post.comments + 1,
            }
          : post,
      ),
    );
    return comment;
  };

  const toggleLike = async (postId: string) => {
    if (!user) {
      throw new Error('Please login to like posts');
    }

    const post = posts.find((entry) => entry.id === postId);
    if (!post) return;

    const response = post.likedByViewer
      ? await api.unlikePost(postId, user.id)
      : await api.likePost(postId, user.id);

    setPosts((prev) =>
      prev.map((entry) =>
        entry.id === postId
          ? {
              ...entry,
              likes: response.likes,
              likedByViewer: response.likedByViewer,
            }
          : entry,
      ),
    );
  };

  const toggleFollow = async (targetUserId: string) => {
    if (!user || targetUserId === user.id) return;

    const targetUser = users.find((entry) => entry.id === targetUserId);
    const response = targetUser?.isFollowing
      ? await api.unfollowUser(targetUserId, user.id)
      : await api.followUser(targetUserId, user.id);

    setUsers((prev) =>
      prev.map((entry) => {
        if (entry.id === response.targetUser.id) return response.targetUser;
        if (entry.id === response.actorUser.id) return response.actorUser;
        return entry;
      }),
    );

    if (response.actorUser.id === user.id) {
      setUser(response.actorUser);
      persistUser(response.actorUser);
    }
  };

  const getUserById = (id: string) => {
    if (user?.id === id) return user;
    return users.find((entry) => entry.id === id);
  };

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      users,
      posts,
      loading,
      authLoading,
      login,
      register,
      logout,
      updateUser,
      addPost,
      refreshPosts,
      refreshUsers,
      getComments,
      addComment,
      toggleLike,
      toggleFollow,
      getUserById,
    }),
    [user, users, posts, loading, authLoading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
