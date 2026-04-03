# Destination Diaries Python Backend (MongoDB)

FastAPI backend for Destination Diaries with MongoDB storage.

## Features

- User APIs (`list`, `get`, `update`)
- Auth APIs (`register`, `login`)
- Post APIs (`list`, `get`, `create`)
- Comment APIs (`list`, `create`)
- Automatic seed data on first startup

## Prerequisites

- Python 3.10+
- MongoDB running locally or via Atlas

## Setup

1. Create and activate a virtual environment:

```bash
python -m venv .venv
.venv\Scripts\activate
```

2. Install dependencies:

```bash
pip install -r requirements.txt
```

3. Copy `.env.example` to `.env` and update values as needed.

4. Start the API server:

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

## Seeded Login

When the database is empty, users and posts are auto-seeded.

- Email: `alex@example.com`
- Password: `password123`

## API Endpoints

- `GET /health`
- `GET /api/users`
- `GET /api/users/{user_id}`
- `PATCH /api/users/{user_id}`
- `POST /api/auth/register`
- `POST /api/auth/login`
- `GET /api/posts?type=&userId=&limit=&offset=`
- `GET /api/posts/{post_id}`
- `POST /api/posts`
- `POST /api/posts/{post_id}/likes`
- `DELETE /api/posts/{post_id}/likes/{user_id}`
- `GET /api/posts/{post_id}/comments`
- `POST /api/posts/{post_id}/comments`
- `POST /api/users/{target_user_id}/follow`
- `DELETE /api/users/{target_user_id}/follow/{user_id}`
- `GET /api/messages/conversations?userId=`
- `POST /api/messages/conversations`
- `GET /api/messages/conversations/{conversation_id}/messages?userId=`
- `POST /api/messages/conversations/{conversation_id}/messages`
- `POST /api/messages/conversations/{conversation_id}/read`
- `WS /ws/messages/{user_id}` (real-time message + conversation events)
