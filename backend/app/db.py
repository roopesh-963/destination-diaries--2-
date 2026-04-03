from __future__ import annotations

import os
from functools import lru_cache

from pymongo import ASCENDING, DESCENDING, MongoClient
from pymongo.collection import Collection
from pymongo.database import Database

from .security import hash_password
from .seed import (
    SEED_COMMENTS,
    SEED_CONVERSATIONS,
    SEED_MESSAGES,
    SEED_POSTS,
    SEED_USERS,
)


@lru_cache
def get_client() -> MongoClient:
    mongo_uri = os.getenv("MONGODB_URI", "mongodb://127.0.0.1:27017")
    return MongoClient(mongo_uri)


def get_database() -> Database:
    db_name = os.getenv("MONGODB_DB_NAME", "dd")
    return get_client()[db_name]


def init_db() -> None:
    db = get_database()
    users: Collection = db["users"]
    posts: Collection = db["posts"]
    comments: Collection = db["comments"]
    likes: Collection = db["likes"]
    follows: Collection = db["follows"]
    conversations: Collection = db["conversations"]
    messages: Collection = db["messages"]

    users.create_index([("id", ASCENDING)], unique=True)
    users.create_index([("username", ASCENDING)], unique=True)
    users.create_index([("email", ASCENDING)], unique=True)

    posts.create_index([("id", ASCENDING)], unique=True)
    posts.create_index([("userId", ASCENDING)])
    posts.create_index([("createdAt", DESCENDING)])

    comments.create_index([("id", ASCENDING)], unique=True)
    comments.create_index([("postId", ASCENDING)])
    comments.create_index([("createdAt", DESCENDING)])

    likes.create_index([("postId", ASCENDING), ("userId", ASCENDING)], unique=True)
    follows.create_index([("followerId", ASCENDING), ("followingId", ASCENDING)], unique=True)
    conversations.create_index([("id", ASCENDING)], unique=True)
    conversations.create_index([("participants", ASCENDING)])
    conversations.create_index([("participantsKey", ASCENDING)], unique=True)
    conversations.create_index([("lastMessageAt", DESCENDING)])
    messages.create_index([("id", ASCENDING)], unique=True)
    messages.create_index([("conversationId", ASCENDING), ("createdAt", ASCENDING)])
    messages.create_index([("conversationId", ASCENDING), ("senderId", ASCENDING)])

    ensure_user_defaults(users)
    seed_if_empty(users, posts, comments, conversations, messages)


def seed_if_empty(
    users: Collection,
    posts: Collection,
    comments: Collection,
    conversations: Collection,
    messages: Collection,
) -> None:
    if users.estimated_document_count() == 0:
        password_hash = hash_password("password123")
        user_docs = [
            {
                **user,
                "passwordHash": password_hash,
            }
            for user in SEED_USERS
        ]
        users.insert_many(user_docs)

    if posts.estimated_document_count() == 0:
        posts.insert_many(SEED_POSTS)

    if comments.estimated_document_count() == 0:
        comments.insert_many(SEED_COMMENTS)
        sync_comment_counts(posts, comments)

    if conversations.estimated_document_count() == 0:
        conversations.insert_many(SEED_CONVERSATIONS)

    if messages.estimated_document_count() == 0:
        messages.insert_many(SEED_MESSAGES)

    sync_conversation_state(conversations, messages)


def ensure_user_defaults(users: Collection) -> None:
    users.update_many(
        {"status": {"$exists": False}},
        {"$set": {"status": "Exploring"}},
    )
    users.update_many(
        {"location": {"$exists": False}},
        {"$set": {"location": "Digital Space"}},
    )
    users.update_many(
        {"website": {"$exists": False}},
        {"$set": {"website": ""}},
    )


def sync_comment_counts(posts: Collection, comments: Collection) -> None:
    counts = {item["_id"]: item["count"] for item in comments.aggregate(
        [
            {"$group": {"_id": "$postId", "count": {"$sum": 1}}},
        ]
    )}
    for post in posts.find({}, {"id": 1, "_id": 0}):
        post_id = post["id"]
        posts.update_one({"id": post_id}, {"$set": {"comments": counts.get(post_id, 0)}})


def sync_conversation_state(conversations: Collection, messages: Collection) -> None:
    for conversation in conversations.find({}, {"id": 1, "participants": 1, "_id": 0}):
        message = messages.find_one(
            {"conversationId": conversation["id"]},
            {"text": 1, "createdAt": 1, "senderId": 1, "_id": 0},
            sort=[("createdAt", -1)],
        )
        if not message:
            continue
        existing = conversations.find_one({"id": conversation["id"]}, {"unreadBy": 1, "_id": 0}) or {}
        unread_by = existing.get("unreadBy")
        if not isinstance(unread_by, dict):
            unread_by = {participant_id: 0 for participant_id in conversation.get("participants", [])}
        conversations.update_one(
            {"id": conversation["id"]},
            {
                "$set": {
                    "lastMessage": message["text"],
                    "lastMessageAt": message["createdAt"],
                    "lastMessageSenderId": message["senderId"],
                    "unreadBy": unread_by,
                }
            },
        )
