export interface User {
  id: string;
  username: string;
  nickname?: string;
  email: string;
  avatar: string;
  bio: string;
  banner: string;
  status: string;
  location: string;
  website: string;
  followers: number;
  following: number;
  isFollowing?: boolean;
}

export interface Post {
  id: string;
  userId: string;
  username: string;
  userAvatar: string;
  type: 'image' | 'video' | 'blog';
  content: string; // URL for image/video, markdown for blog
  title?: string;
  caption?: string;
  timestamp: string;
  likes: number;
  comments: number;
  tags: string[];
  thumbnail?: string;
  likedByViewer?: boolean;
}

export interface Comment {
  id: string;
  postId: string;
  userId: string;
  username: string;
  userAvatar: string;
  text: string;
  timestamp: string;
}

export interface PostLikeResponse {
  postId: string;
  likes: number;
  likedByViewer: boolean;
}

export interface FollowActionResponse {
  targetUser: User;
  actorUser: User;
}

export interface Conversation {
  id: string;
  participantIds: string[];
  otherUser: User;
  lastMessage: string;
  lastMessageAt: string;
  lastMessageSenderId: string;
  unreadCount: number;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderUsername: string;
  senderAvatar: string;
  text: string;
  createdAt: string;
  isOwn: boolean;
}
