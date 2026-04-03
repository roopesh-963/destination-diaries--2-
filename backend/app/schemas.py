from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, EmailStr, Field

PostType = Literal["image", "video", "blog"]


class UserPublic(BaseModel):
    id: str
    username: str
    nickname: str = ""
    email: EmailStr
    avatar: str
    bio: str
    banner: str
    status: str = "Exploring"
    location: str = "Digital Space"
    website: str = ""
    followers: int
    following: int
    isFollowing: bool = False


class UserUpdate(BaseModel):
    username: str | None = Field(default=None, min_length=3, max_length=30)
    nickname: str | None = Field(default=None, max_length=30)
    bio: str | None = None
    avatar: str | None = None
    banner: str | None = None
    status: str | None = Field(default=None, min_length=2, max_length=60)
    location: str | None = Field(default=None, min_length=2, max_length=80)
    website: str | None = Field(default=None, max_length=120)


class AuthLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)


class AuthRegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=30)
    email: EmailStr
    password: str = Field(min_length=6)


class AuthResponse(BaseModel):
    token: str
    user: UserPublic


class PostCreate(BaseModel):
    userId: str
    type: PostType
    content: str
    title: str | None = None
    caption: str | None = None
    tags: list[str] = Field(default_factory=list)
    thumbnail: str | None = None


class PostResponse(BaseModel):
    id: str
    userId: str
    username: str
    userAvatar: str
    type: PostType
    content: str
    title: str | None = None
    caption: str | None = None
    timestamp: str
    likes: int
    comments: int
    tags: list[str]
    thumbnail: str | None = None
    likedByViewer: bool = False


class PostLikeRequest(BaseModel):
    userId: str


class PostLikeResponse(BaseModel):
    postId: str
    likes: int
    likedByViewer: bool


class CommentCreate(BaseModel):
    userId: str
    text: str = Field(min_length=1, max_length=1500)


class CommentResponse(BaseModel):
    id: str
    postId: str
    userId: str
    username: str
    userAvatar: str
    text: str
    timestamp: str


class FollowActionRequest(BaseModel):
    userId: str


class FollowActionResponse(BaseModel):
    targetUser: UserPublic
    actorUser: UserPublic


class ConversationCreateRequest(BaseModel):
    userId: str
    targetUserId: str
    initialText: str | None = Field(default=None, max_length=1500)


class ConversationReadRequest(BaseModel):
    userId: str


class DirectMessageCreateRequest(BaseModel):
    userId: str
    text: str = Field(min_length=1, max_length=1500)


class DirectMessageResponse(BaseModel):
    id: str
    conversationId: str
    senderId: str
    senderUsername: str
    senderAvatar: str
    text: str
    createdAt: str
    isOwn: bool


class ConversationResponse(BaseModel):
    id: str
    participantIds: list[str]
    otherUser: UserPublic
    lastMessage: str
    lastMessageAt: str
    lastMessageSenderId: str
    unreadCount: int
