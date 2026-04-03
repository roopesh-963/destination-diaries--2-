from __future__ import annotations

import os
import uuid
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any

from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from dotenv import load_dotenv

from .db import get_database, init_db
from .schemas import (
    AuthLoginRequest,
    AuthRegisterRequest,
    AuthResponse,
    CommentCreate,
    CommentResponse,
    ConversationCreateRequest,
    ConversationReadRequest,
    ConversationResponse,
    DirectMessageCreateRequest,
    DirectMessageResponse,
    FollowActionRequest,
    FollowActionResponse,
    PostCreate,
    PostLikeRequest,
    PostLikeResponse,
    PostResponse,
    PostType,
    UserPublic,
    UserUpdate,
)
from .security import hash_password, verify_password

load_dotenv()

app = FastAPI(title="Destination Diaries API", version="1.0.0")


class MessageHub:
    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, user_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._connections[user_id].add(websocket)

    def disconnect(self, user_id: str, websocket: WebSocket) -> None:
        if user_id not in self._connections:
            return
        self._connections[user_id].discard(websocket)
        if not self._connections[user_id]:
            self._connections.pop(user_id, None)

    async def send_to_user(self, user_id: str, payload: dict[str, Any]) -> None:
        sockets = list(self._connections.get(user_id, set()))
        if not sockets:
            return
        stale: list[WebSocket] = []
        for socket in sockets:
            try:
                await socket.send_json(payload)
            except Exception:
                stale.append(socket)
        for socket in stale:
            self.disconnect(user_id, socket)


message_hub = MessageHub()

cors_origins = [
    origin.strip()
    for origin in os.getenv(
        "BACKEND_CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001,http://127.0.0.1:3001",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup() -> None:
    init_db()


def _users_collection():
    return get_database()["users"]


def _posts_collection():
    return get_database()["posts"]


def _comments_collection():
    return get_database()["comments"]


def _likes_collection():
    return get_database()["likes"]


def _follows_collection():
    return get_database()["follows"]


def _conversations_collection():
    return get_database()["conversations"]


def _messages_collection():
    return get_database()["messages"]


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _is_following(viewer_id: str | None, target_id: str) -> bool:
    if not viewer_id or viewer_id == target_id:
        return False
    return _follows_collection().find_one(
        {"followerId": viewer_id, "followingId": target_id},
        {"_id": 1},
    ) is not None


def _public_user_from_doc(user_doc: dict, viewer_id: str | None = None) -> UserPublic:
    return UserPublic(
        id=user_doc["id"],
        username=user_doc["username"],
        nickname=user_doc.get("nickname", ""),
        email=user_doc["email"],
        avatar=user_doc["avatar"],
        bio=user_doc.get("bio", ""),
        banner=user_doc.get("banner", ""),
        status=user_doc.get("status", "Exploring"),
        location=user_doc.get("location", "Digital Space"),
        website=user_doc.get("website", ""),
        followers=user_doc.get("followers", 0),
        following=user_doc.get("following", 0),
        isFollowing=_is_following(viewer_id, user_doc["id"]),
    )


def _post_from_doc(post_doc: dict, liked_by_viewer: bool = False) -> PostResponse:
    return PostResponse(
        id=post_doc["id"],
        userId=post_doc["userId"],
        username=post_doc["username"],
        userAvatar=post_doc["userAvatar"],
        type=post_doc["type"],
        content=post_doc["content"],
        title=post_doc.get("title"),
        caption=post_doc.get("caption"),
        timestamp=post_doc["timestamp"],
        likes=post_doc["likes"],
        comments=post_doc["comments"],
        tags=post_doc.get("tags", []),
        thumbnail=post_doc.get("thumbnail"),
        likedByViewer=liked_by_viewer,
    )


def _liked_post_ids(viewer_id: str, post_ids: list[str]) -> set[str]:
    if not post_ids:
        return set()
    cursor = _likes_collection().find(
        {"userId": viewer_id, "postId": {"$in": post_ids}},
        {"_id": 0, "postId": 1},
    )
    return {item["postId"] for item in cursor}


def _conversation_key(participant_ids: list[str]) -> str:
    return ":".join(sorted(participant_ids))


def _get_user_or_404(user_id: str) -> dict:
    user = _users_collection().find_one({"id": user_id}, {"_id": 0, "passwordHash": 0})
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


def _conversation_from_doc(conversation_doc: dict, requester_id: str) -> ConversationResponse:
    participants = conversation_doc.get("participants", [])
    other_user_id = next((participant for participant in participants if participant != requester_id), requester_id)
    other_user_doc = _get_user_or_404(other_user_id)
    unread_by = conversation_doc.get("unreadBy", {})
    unread_count = unread_by.get(requester_id, 0) if isinstance(unread_by, dict) else 0
    return ConversationResponse(
        id=conversation_doc["id"],
        participantIds=participants,
        otherUser=_public_user_from_doc(other_user_doc, viewer_id=requester_id),
        lastMessage=conversation_doc.get("lastMessage", ""),
        lastMessageAt=conversation_doc.get("lastMessageAt", conversation_doc.get("createdAt", _now_iso())),
        lastMessageSenderId=conversation_doc.get("lastMessageSenderId", ""),
        unreadCount=unread_count,
    )


def _message_from_doc(message_doc: dict, requester_id: str) -> DirectMessageResponse:
    sender = _get_user_or_404(message_doc["senderId"])
    return DirectMessageResponse(
        id=message_doc["id"],
        conversationId=message_doc["conversationId"],
        senderId=message_doc["senderId"],
        senderUsername=sender["username"],
        senderAvatar=sender["avatar"],
        text=message_doc["text"],
        createdAt=message_doc["createdAt"],
        isOwn=message_doc["senderId"] == requester_id,
    )


def _comment_from_doc(comment_doc: dict) -> CommentResponse:
    return CommentResponse(
        id=comment_doc["id"],
        postId=comment_doc["postId"],
        userId=comment_doc["userId"],
        username=comment_doc["username"],
        userAvatar=comment_doc["userAvatar"],
        text=comment_doc["text"],
        timestamp=comment_doc["timestamp"],
    )


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.websocket("/ws/messages/{user_id}")
async def message_socket(websocket: WebSocket, user_id: str) -> None:
    if not _users_collection().find_one({"id": user_id}, {"_id": 1}):
        await websocket.close(code=1008, reason="User not found")
        return
    await message_hub.connect(user_id, websocket)
    try:
        while True:
            payload = await websocket.receive_text()
            if payload.strip().lower() == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        message_hub.disconnect(user_id, websocket)
    except Exception:
        message_hub.disconnect(user_id, websocket)
        try:
            await websocket.close()
        except Exception:
            pass


@app.get("/api/users", response_model=list[UserPublic])
def list_users(viewerId: str | None = Query(default=None)) -> list[UserPublic]:
    users = _users_collection().find({}, {"_id": 0, "passwordHash": 0}).sort("username", 1)
    return [_public_user_from_doc(user, viewer_id=viewerId) for user in users]


@app.get("/api/users/{user_id}", response_model=UserPublic)
def get_user(user_id: str, viewerId: str | None = Query(default=None)) -> UserPublic:
    user = _users_collection().find_one({"id": user_id}, {"_id": 0, "passwordHash": 0})
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return _public_user_from_doc(user, viewer_id=viewerId)


@app.patch("/api/users/{user_id}", response_model=UserPublic)
def update_user(user_id: str, payload: UserUpdate, viewerId: str | None = Query(default=None)) -> UserPublic:
    updates = {key: value for key, value in payload.model_dump().items() if value is not None}
    if not updates:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No fields to update")

    users = _users_collection()
    if "username" in updates:
        existing = users.find_one({"username": updates["username"], "id": {"$ne": user_id}}, {"_id": 1})
        if existing:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already taken")

    updated = _users_collection().find_one_and_update(
        {"id": user_id},
        {"$set": updates},
        return_document=ReturnDocument.AFTER,
        projection={"_id": 0, "passwordHash": 0},
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    propagated_updates = {}
    if "username" in updates:
        propagated_updates["username"] = updates["username"]
    if "avatar" in updates:
        propagated_updates["userAvatar"] = updates["avatar"]

    if propagated_updates:
        _posts_collection().update_many({"userId": user_id}, {"$set": propagated_updates})
        _comments_collection().update_many({"userId": user_id}, {"$set": propagated_updates})

    return _public_user_from_doc(updated, viewer_id=viewerId)


@app.post("/api/auth/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: AuthRegisterRequest) -> AuthResponse:
    users = _users_collection()
    if users.find_one({"email": payload.email}, {"_id": 1}):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")
    if users.find_one({"username": payload.username}, {"_id": 1}):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username already taken")

    user_id = uuid.uuid4().hex[:8]
    user_doc = {
        "id": user_id,
        "username": payload.username,
        "nickname": "",
        "email": payload.email,
        "passwordHash": hash_password(payload.password),
        "avatar": f"https://picsum.photos/seed/{user_id}/200/200",
        "bio": "New traveler on Destination Diaries.",
        "banner": f"https://picsum.photos/seed/banner-{user_id}/1200/400",
        "status": "Just joined Destination Diaries",
        "location": "Digital Space",
        "website": "",
        "followers": 0,
        "following": 0,
    }
    users.insert_one(user_doc)
    return AuthResponse(token=uuid.uuid4().hex, user=_public_user_from_doc(user_doc, viewer_id=user_id))


@app.post("/api/auth/login", response_model=AuthResponse)
def login(payload: AuthLoginRequest) -> AuthResponse:
    user_doc = _users_collection().find_one({"email": payload.email}, {"_id": 0})
    if not user_doc or not verify_password(payload.password, user_doc["passwordHash"]):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")
    return AuthResponse(
        token=uuid.uuid4().hex,
        user=_public_user_from_doc(user_doc, viewer_id=user_doc["id"]),
    )


@app.get("/api/posts", response_model=list[PostResponse])
def list_posts(
    type: PostType | None = Query(default=None),
    userId: str | None = Query(default=None),
    viewerId: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[PostResponse]:
    query: dict[str, str] = {}
    if type is not None:
        query["type"] = type
    if userId is not None:
        query["userId"] = userId

    post_docs = list(
        _posts_collection()
        .find(query, {"_id": 0})
        .sort("createdAt", -1)
        .skip(offset)
        .limit(limit)
    )
    liked_ids = _liked_post_ids(viewerId, [doc["id"] for doc in post_docs]) if viewerId else set()
    return [_post_from_doc(post_doc, liked_by_viewer=post_doc["id"] in liked_ids) for post_doc in post_docs]


@app.get("/api/posts/{post_id}", response_model=PostResponse)
def get_post(post_id: str, viewerId: str | None = Query(default=None)) -> PostResponse:
    post_doc = _posts_collection().find_one({"id": post_id}, {"_id": 0})
    if not post_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    liked_by_viewer = False
    if viewerId:
        liked_by_viewer = _likes_collection().find_one(
            {"postId": post_id, "userId": viewerId},
            {"_id": 1},
        ) is not None
    return _post_from_doc(post_doc, liked_by_viewer=liked_by_viewer)


@app.post("/api/posts", response_model=PostResponse, status_code=status.HTTP_201_CREATED)
def create_post(payload: PostCreate) -> PostResponse:
    user_doc = _users_collection().find_one({"id": payload.userId}, {"_id": 0, "passwordHash": 0})
    if not user_doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    post_doc = {
        "id": f"p_{uuid.uuid4().hex[:10]}",
        "userId": payload.userId,
        "username": user_doc["username"],
        "userAvatar": user_doc["avatar"],
        "type": payload.type,
        "content": payload.content,
        "title": payload.title,
        "caption": payload.caption,
        "timestamp": "Just now",
        "likes": 0,
        "comments": 0,
        "tags": payload.tags,
        "thumbnail": payload.thumbnail,
        "createdAt": _now_iso(),
    }
    _posts_collection().insert_one(post_doc)
    return _post_from_doc(post_doc)


@app.post("/api/posts/{post_id}/likes", response_model=PostLikeResponse)
def like_post(post_id: str, payload: PostLikeRequest) -> PostLikeResponse:
    if not _users_collection().find_one({"id": payload.userId}, {"_id": 1}):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    post = _posts_collection().find_one({"id": post_id}, {"_id": 0})
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")

    try:
        _likes_collection().insert_one(
            {"postId": post_id, "userId": payload.userId, "createdAt": _now_iso()}
        )
        _posts_collection().update_one({"id": post_id}, {"$inc": {"likes": 1}})
    except DuplicateKeyError:
        pass

    updated_post = _posts_collection().find_one({"id": post_id}, {"_id": 0})
    return PostLikeResponse(
        postId=post_id,
        likes=updated_post["likes"],
        likedByViewer=True,
    )


@app.delete("/api/posts/{post_id}/likes/{user_id}", response_model=PostLikeResponse)
def unlike_post(post_id: str, user_id: str) -> PostLikeResponse:
    post = _posts_collection().find_one({"id": post_id}, {"_id": 0})
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")

    deleted = _likes_collection().delete_one({"postId": post_id, "userId": user_id})
    if deleted.deleted_count:
        _posts_collection().update_one({"id": post_id, "likes": {"$gt": 0}}, {"$inc": {"likes": -1}})

    updated_post = _posts_collection().find_one({"id": post_id}, {"_id": 0})
    return PostLikeResponse(
        postId=post_id,
        likes=updated_post["likes"],
        likedByViewer=False,
    )


@app.get("/api/posts/{post_id}/comments", response_model=list[CommentResponse])
def list_comments(post_id: str) -> list[CommentResponse]:
    if not _posts_collection().find_one({"id": post_id}, {"_id": 1}):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")
    comments = _comments_collection().find({"postId": post_id}, {"_id": 0}).sort("createdAt", -1)
    return [_comment_from_doc(comment_doc) for comment_doc in comments]


@app.post("/api/posts/{post_id}/comments", response_model=CommentResponse, status_code=status.HTTP_201_CREATED)
def create_comment(post_id: str, payload: CommentCreate) -> CommentResponse:
    post = _posts_collection().find_one({"id": post_id}, {"_id": 0})
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found")

    user = _users_collection().find_one({"id": payload.userId}, {"_id": 0, "passwordHash": 0})
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    comment_doc = {
        "id": f"c_{uuid.uuid4().hex[:10]}",
        "postId": post_id,
        "userId": payload.userId,
        "username": user["username"],
        "userAvatar": user["avatar"],
        "text": payload.text.strip(),
        "timestamp": "Just now",
        "createdAt": _now_iso(),
    }
    _comments_collection().insert_one(comment_doc)
    _posts_collection().update_one({"id": post_id}, {"$inc": {"comments": 1}})
    return _comment_from_doc(comment_doc)


@app.get("/api/messages/conversations", response_model=list[ConversationResponse])
def list_conversations(userId: str = Query(...)) -> list[ConversationResponse]:
    _get_user_or_404(userId)
    conversations = list(
        _conversations_collection()
        .find({"participants": userId}, {"_id": 0})
        .sort("lastMessageAt", -1)
    )
    return [_conversation_from_doc(conversation, requester_id=userId) for conversation in conversations]


@app.post("/api/messages/conversations", response_model=ConversationResponse, status_code=status.HTTP_201_CREATED)
async def create_conversation(payload: ConversationCreateRequest) -> ConversationResponse:
    if payload.userId == payload.targetUserId:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot create conversation with yourself")

    _get_user_or_404(payload.userId)
    _get_user_or_404(payload.targetUserId)
    participants = sorted([payload.userId, payload.targetUserId])
    participants_key = _conversation_key(participants)
    conversations = _conversations_collection()
    messages = _messages_collection()

    existing = conversations.find_one({"participantsKey": participants_key}, {"_id": 0})
    if existing:
        return _conversation_from_doc(existing, requester_id=payload.userId)

    conversation_id = f"dm_{uuid.uuid4().hex[:12]}"
    now = _now_iso()
    conversation_doc = {
        "id": conversation_id,
        "participants": participants,
        "participantsKey": participants_key,
        "lastMessage": payload.initialText.strip() if payload.initialText else "",
        "lastMessageAt": now,
        "lastMessageSenderId": payload.userId,
        "unreadBy": {participant: 0 for participant in participants},
        "createdAt": now,
    }

    if payload.initialText and payload.initialText.strip():
        message_doc = {
            "id": f"m_{uuid.uuid4().hex[:12]}",
            "conversationId": conversation_id,
            "senderId": payload.userId,
            "text": payload.initialText.strip(),
            "createdAt": now,
            "readBy": [payload.userId],
        }
        messages.insert_one(message_doc)
        conversation_doc["unreadBy"][payload.targetUserId] = 1

    conversations.insert_one(conversation_doc)
    created = conversations.find_one({"id": conversation_id}, {"_id": 0})
    for participant_id in participants:
        conversation_payload = _conversation_from_doc(created, requester_id=participant_id)
        await message_hub.send_to_user(
            participant_id,
            {
                "type": "conversation:new",
                "conversation": conversation_payload.model_dump(),
            },
        )

    if payload.initialText and payload.initialText.strip():
        initial_message = messages.find_one(
            {"conversationId": conversation_id},
            {"_id": 0},
            sort=[("createdAt", -1)],
        )
        if initial_message:
            for participant_id in participants:
                message_payload = _message_from_doc(initial_message, requester_id=participant_id)
                await message_hub.send_to_user(
                    participant_id,
                    {
                        "type": "message:new",
                        "conversationId": conversation_id,
                        "conversation": _conversation_from_doc(created, requester_id=participant_id).model_dump(),
                        "message": message_payload.model_dump(),
                    },
                )

    return _conversation_from_doc(created, requester_id=payload.userId)


@app.get("/api/messages/conversations/{conversation_id}/messages", response_model=list[DirectMessageResponse])
def list_messages(
    conversation_id: str,
    userId: str = Query(...),
    limit: int = Query(default=200, ge=1, le=500),
) -> list[DirectMessageResponse]:
    _get_user_or_404(userId)
    conversations = _conversations_collection()
    messages = _messages_collection()

    conversation = conversations.find_one({"id": conversation_id}, {"_id": 0})
    if not conversation:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    if userId not in conversation.get("participants", []):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Conversation access denied")

    message_docs = list(
        messages.find({"conversationId": conversation_id}, {"_id": 0}).sort("createdAt", 1).limit(limit)
    )

    unread_by = conversation.get("unreadBy", {}) if isinstance(conversation.get("unreadBy"), dict) else {}
    unread_by[userId] = 0
    conversations.update_one({"id": conversation_id}, {"$set": {"unreadBy": unread_by}})
    messages.update_many(
        {"conversationId": conversation_id, "senderId": {"$ne": userId}},
        {"$addToSet": {"readBy": userId}},
    )

    return [_message_from_doc(message_doc, requester_id=userId) for message_doc in message_docs]


@app.post("/api/messages/conversations/{conversation_id}/messages", response_model=DirectMessageResponse)
async def send_message(conversation_id: str, payload: DirectMessageCreateRequest) -> DirectMessageResponse:
    sender = _get_user_or_404(payload.userId)
    conversations = _conversations_collection()
    messages = _messages_collection()
    conversation = conversations.find_one({"id": conversation_id}, {"_id": 0})
    if not conversation:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    participants = conversation.get("participants", [])
    if payload.userId not in participants:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Conversation access denied")

    now = _now_iso()
    text = payload.text.strip()
    message_doc = {
        "id": f"m_{uuid.uuid4().hex[:12]}",
        "conversationId": conversation_id,
        "senderId": payload.userId,
        "text": text,
        "createdAt": now,
        "readBy": [payload.userId],
    }
    messages.insert_one(message_doc)

    unread_by = conversation.get("unreadBy", {}) if isinstance(conversation.get("unreadBy"), dict) else {}
    for participant in participants:
        unread_by[participant] = 0 if participant == payload.userId else int(unread_by.get(participant, 0)) + 1

    conversations.update_one(
        {"id": conversation_id},
        {
            "$set": {
                "lastMessage": text,
                "lastMessageAt": now,
                "lastMessageSenderId": payload.userId,
                "unreadBy": unread_by,
            }
        },
    )

    updated_conversation = conversations.find_one({"id": conversation_id}, {"_id": 0})
    for participant_id in participants:
        conversation_payload = _conversation_from_doc(updated_conversation, requester_id=participant_id)
        message_payload = DirectMessageResponse(
            id=message_doc["id"],
            conversationId=conversation_id,
            senderId=payload.userId,
            senderUsername=sender["username"],
            senderAvatar=sender["avatar"],
            text=text,
            createdAt=now,
            isOwn=participant_id == payload.userId,
        )
        await message_hub.send_to_user(
            participant_id,
            {
                "type": "message:new",
                "conversationId": conversation_id,
                "conversation": conversation_payload.model_dump(),
                "message": message_payload.model_dump(),
            },
        )

    return DirectMessageResponse(
        id=message_doc["id"],
        conversationId=conversation_id,
        senderId=payload.userId,
        senderUsername=sender["username"],
        senderAvatar=sender["avatar"],
        text=text,
        createdAt=now,
        isOwn=True,
    )


@app.post("/api/messages/conversations/{conversation_id}/read", response_model=ConversationResponse)
async def mark_conversation_read(conversation_id: str, payload: ConversationReadRequest) -> ConversationResponse:
    _get_user_or_404(payload.userId)
    conversations = _conversations_collection()
    messages = _messages_collection()
    conversation = conversations.find_one({"id": conversation_id}, {"_id": 0})
    if not conversation:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found")
    if payload.userId not in conversation.get("participants", []):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Conversation access denied")

    unread_by = conversation.get("unreadBy", {}) if isinstance(conversation.get("unreadBy"), dict) else {}
    unread_by[payload.userId] = 0
    conversations.update_one({"id": conversation_id}, {"$set": {"unreadBy": unread_by}})
    messages.update_many(
        {"conversationId": conversation_id, "senderId": {"$ne": payload.userId}},
        {"$addToSet": {"readBy": payload.userId}},
    )

    updated = conversations.find_one({"id": conversation_id}, {"_id": 0})
    for participant_id in conversation.get("participants", []):
        conversation_payload = _conversation_from_doc(updated, requester_id=participant_id)
        await message_hub.send_to_user(
            participant_id,
            {
                "type": "conversation:update",
                "conversation": conversation_payload.model_dump(),
            },
        )
    return _conversation_from_doc(updated, requester_id=payload.userId)


@app.post("/api/users/{target_user_id}/follow", response_model=FollowActionResponse)
def follow_user(target_user_id: str, payload: FollowActionRequest) -> FollowActionResponse:
    if payload.userId == target_user_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot follow yourself")

    users = _users_collection()
    target_user = users.find_one({"id": target_user_id}, {"_id": 0, "passwordHash": 0})
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    actor_user = users.find_one({"id": payload.userId}, {"_id": 0, "passwordHash": 0})
    if not actor_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    try:
        _follows_collection().insert_one(
            {"followerId": payload.userId, "followingId": target_user_id, "createdAt": _now_iso()}
        )
        users.update_one({"id": target_user_id}, {"$inc": {"followers": 1}})
        users.update_one({"id": payload.userId}, {"$inc": {"following": 1}})
    except DuplicateKeyError:
        pass

    updated_target = users.find_one({"id": target_user_id}, {"_id": 0, "passwordHash": 0})
    updated_actor = users.find_one({"id": payload.userId}, {"_id": 0, "passwordHash": 0})
    return FollowActionResponse(
        targetUser=_public_user_from_doc(updated_target, viewer_id=payload.userId),
        actorUser=_public_user_from_doc(updated_actor, viewer_id=payload.userId),
    )


@app.delete("/api/users/{target_user_id}/follow/{user_id}", response_model=FollowActionResponse)
def unfollow_user(target_user_id: str, user_id: str) -> FollowActionResponse:
    users = _users_collection()
    target_user = users.find_one({"id": target_user_id}, {"_id": 0, "passwordHash": 0})
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    actor_user = users.find_one({"id": user_id}, {"_id": 0, "passwordHash": 0})
    if not actor_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    deleted = _follows_collection().delete_one({"followerId": user_id, "followingId": target_user_id})
    if deleted.deleted_count:
        users.update_one({"id": target_user_id, "followers": {"$gt": 0}}, {"$inc": {"followers": -1}})
        users.update_one({"id": user_id, "following": {"$gt": 0}}, {"$inc": {"following": -1}})

    updated_target = users.find_one({"id": target_user_id}, {"_id": 0, "passwordHash": 0})
    updated_actor = users.find_one({"id": user_id}, {"_id": 0, "passwordHash": 0})
    return FollowActionResponse(
        targetUser=_public_user_from_doc(updated_target, viewer_id=user_id),
        actorUser=_public_user_from_doc(updated_actor, viewer_id=user_id),
    )
