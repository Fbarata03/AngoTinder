from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect, Query, UploadFile, File, Request
from pydantic import BaseModel
import asyncpg
import json as _json
from database import get_db, get_pool, publish_event
from auth_utils import get_current_user_id, decode_token
from notif_manager import notif_manager
import os
import uuid

from media import compress_webp, dir_size_bytes, note_written, chat_dir
import time
import base64
import hmac
import hashlib
import cloudinary
import cloudinary.uploader

CLOUDINARY_ENABLED = bool(os.getenv("CLOUDINARY_CLOUD_NAME"))
if CLOUDINARY_ENABLED:
    cloudinary.config(
        cloud_name=os.getenv("CLOUDINARY_CLOUD_NAME"),
        api_key=os.getenv("CLOUDINARY_API_KEY"),
        api_secret=os.getenv("CLOUDINARY_API_SECRET"),
    )

router = APIRouter()

# Signaling message types (not stored in DB — just forwarded)
SIGNAL_TYPES = {"call-offer", "call-answer", "ice-candidate", "call-end", "call-reject", "call-busy", "call-ready", "typing", "typing-stop", "mark_read"}
# Signals that must also reach the other user when they do NOT have this chat open.
CALL_RING_SIGNALS = {"call-offer", "call-end", "call-reject"}
TURN_URLS = [u.strip() for u in (os.getenv("TURN_URLS", "") or "").split(",") if u.strip()]
TURN_SHARED_SECRET = os.getenv("TURN_SHARED_SECRET", "") or ""
TURN_TTL_SECONDS = int(os.getenv("TURN_TTL_SECONDS", "3600") or "3600")


class ConnectionManager:
    def __init__(self):
        self.rooms: dict[str, list[tuple[WebSocket, str]]] = {}

    async def connect(self, ws: WebSocket, match_id: str, user_id: str):
        await ws.accept()
        if match_id not in self.rooms:
            self.rooms[match_id] = []
        self.rooms[match_id].append((ws, user_id))

    def disconnect(self, ws: WebSocket, match_id: str):
        if match_id in self.rooms:
            self.rooms[match_id] = [(w, u) for w, u in self.rooms[match_id] if w != ws]

    async def broadcast(self, match_id: str, message: dict):
        """Send to ALL users in the room."""
        if match_id in self.rooms:
            dead = []
            for ws, _ in self.rooms[match_id]:
                try:
                    await ws.send_json(message)
                except Exception:
                    dead.append(ws)
            for ws in dead:
                self.disconnect(ws, match_id)

    async def forward_to_others(self, match_id: str, sender_id: str, message: dict):
        """Forward signaling message to everyone except the sender."""
        if match_id in self.rooms:
            dead = []
            for ws, uid in self.rooms[match_id]:
                if uid != sender_id:
                    try:
                        await ws.send_json(message)
                    except Exception:
                        dead.append(ws)
            for ws in dead:
                self.disconnect(ws, match_id)


manager = ConnectionManager()


class SendMessageRequest(BaseModel):
    text: str
    reply_to: int | None = None


def serialize_msg(row) -> dict:
    d = dict(row)
    if d.get("created_at") and not isinstance(d["created_at"], str):
        d["created_at"] = d["created_at"].isoformat()
    return d


# Chat media expires (24 h by default) and is cleaned hourly; this caps the disk in between.
CHAT_MEDIA_MAX_MB = int(os.getenv("CHAT_MEDIA_MAX_MB", "3072") or "3072")


def chat_media_dir() -> str:
    return chat_dir()


@router.post("/start/{target_user_id}")
async def start_conversation(
    target_user_id: str,
    user_id: str = Depends(get_current_user_id),
    db: asyncpg.Connection = Depends(get_db),
):
    """Create or retrieve a direct conversation between two users (no swipe needed)."""
    if target_user_id == user_id:
        raise HTTPException(status_code=400, detail="Não podes iniciar conversa contigo mesmo")
    target = await db.fetchrow("SELECT id FROM users WHERE id=$1", target_user_id)
    if not target:
        raise HTTPException(status_code=404, detail="Utilizador não encontrado")
    existing = await db.fetchrow(
        "SELECT id FROM matches WHERE (user1_id=$1 AND user2_id=$2) OR (user1_id=$2 AND user2_id=$1)",
        user_id, target_user_id,
    )
    if existing:
        return {"match_id": existing["id"], "created": False}
    new_id = str(uuid.uuid4())
    await db.execute(
        "INSERT INTO matches (id, user1_id, user2_id) VALUES ($1, $2, $3)",
        new_id, user_id, target_user_id,
    )
    return {"match_id": new_id, "created": True}


@router.get("/turn/credentials")
async def turn_credentials(user_id: str = Depends(get_current_user_id)):
    if not TURN_URLS or not TURN_SHARED_SECRET:
        raise HTTPException(status_code=501, detail="TURN não configurado no servidor")
    ttl = max(300, min(TURN_TTL_SECONDS, 24 * 3600))
    exp = int(time.time()) + ttl
    username = f"{exp}:{user_id}"
    digest = hmac.new(TURN_SHARED_SECRET.encode("utf-8"), username.encode("utf-8"), hashlib.sha1).digest()
    credential = base64.b64encode(digest).decode("utf-8")
    return {"urls": TURN_URLS, "username": username, "credential": credential, "ttl": ttl}


@router.post("/upload")
async def upload_chat_media(
    request: Request,
    file: UploadFile = File(...),
    type: str = "image",
    ttl_hours: int = 24,
    user_id: str = Depends(get_current_user_id),
):
    contents = await file.read()
    if type not in ("image", "audio", "video", "doc"):
        raise HTTPException(status_code=400, detail="Tipo inválido")

    size_limits = {
        "image": 25 * 1024 * 1024,  # compressed to ~350 KB before storing
        "audio": 20 * 1024 * 1024,
        "video": 50 * 1024 * 1024,
        "doc":   20 * 1024 * 1024,
    }
    if len(contents) > size_limits[type]:
        limit_mb = size_limits[type] // (1024 * 1024)
        raise HTTPException(status_code=400, detail=f"Ficheiro demasiado grande (máx. {limit_mb} MB)")

    ext = (file.filename.split(".")[-1] if file.filename else "").lower()
    valid_exts = {
        "image": {"jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "bmp", "tif", "tiff", "avif"},
        "audio": {"webm", "ogg", "opus", "mp3", "m4a", "mp4", "aac", "wav", "amr", "3gp"},
        "video": {"mp4", "webm", "mov", "m4v", "3gp", "mkv"},
        # Office/ODF/text/archives only — nothing a browser would execute (no html/svg/js).
        "doc":   {"pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp",
                  "rtf", "txt", "csv", "epub", "zip", "rar", "7z"},
    }
    default_exts = {"image": "jpg", "audio": "webm", "video": "mp4", "doc": "bin"}
    if ext not in valid_exts.get(type, set()):
        ext = default_exts[type]

    # Phone photos arrive at 3–10 MB; WebP ≤ ~350 KB keeps 1,000 people sharing photos affordable.
    # GIFs are left alone so animations survive.
    if type == "image" and ext != "gif":
        compressed = compress_webp(contents, max_w=1600, max_h=1600, max_kb=350)
        if compressed is not contents:  # decoded and re-encoded (incl. HEIC → WebP)
            contents, ext = compressed, "webp"
        elif ext in ("heic", "heif", "tif", "tiff", "bmp"):
            # Could not decode and browsers can't show these formats: refuse clearly.
            raise HTTPException(status_code=400, detail="Formato de imagem não suportado. Envia em JPG ou PNG.")

    tokens = {"image": "img:", "audio": "aud:", "video": "vid:", "doc": "doc:"}
    token = tokens[type]
    original_filename = os.path.basename(file.filename) if file.filename else f"ficheiro.{ext}"

    if CLOUDINARY_ENABLED and type != "doc":
        resource_type = "image" if type == "image" else "video"
        try:
            result = cloudinary.uploader.upload(
                contents,
                folder="angotinder/chat",
                resource_type=resource_type,
            )
            url = result["secure_url"]
            return {"url": url, "text": f"{token}{url}", "filename": original_filename}
        except Exception as exc:
            # e.g. "Invalid api_key": fall back to local disk rather than a 500.
            print(f"[chat-media] Cloudinary falhou, a guardar em disco: {exc}")

    media_dir = chat_media_dir()
    max_bytes = max(0, CHAT_MEDIA_MAX_MB) * 1024 * 1024
    if max_bytes and dir_size_bytes(media_dir) + len(contents) > max_bytes:
        # Free expired files first, then re-measure before refusing.
        try:
            from database import cleanup_chat_files_sync
            cleanup_chat_files_sync()
        except Exception:
            pass
        if dir_size_bytes(media_dir, fresh=True) + len(contents) > max_bytes:
            raise HTTPException(status_code=507, detail="O espaço para ficheiros está cheio de momento. Tenta daqui a pouco.")

    exp = int(time.time()) + max(1, ttl_hours) * 3600
    filename = f"{uuid.uuid4()}__exp{exp}.{ext}"
    path = os.path.join(media_dir, filename)
    with open(path, "wb") as f:
        f.write(contents)
    note_written(media_dir, len(contents))
    url_path = f"/static/chat/{filename}"
    base = str(request.base_url).rstrip("/")
    url = f"{base}{url_path}"
    text = f"{token}{url}|{original_filename}" if type == "doc" else f"{token}{url}"
    return {"url": url, "text": text, "filename": original_filename}


@router.get("/{match_id}")
async def get_messages(
    match_id: str,
    limit: int = Query(120, ge=1, le=200),
    before_id: int | None = Query(None, ge=1),
    user_id: str = Depends(get_current_user_id),
    db: asyncpg.Connection = Depends(get_db),
):
    row = await db.fetchrow(
        "SELECT id FROM matches WHERE id=$1 AND (user1_id=$2 OR user2_id=$3)",
        match_id, user_id, user_id,
    )
    if not row:
        raise HTTPException(status_code=403, detail="Sem permissão")

    if before_id:
        rows = await db.fetch(
            """SELECT m.*, u.name as sender_name
               FROM messages m
               JOIN users u ON u.id = m.sender_id
               WHERE m.match_id=$1 AND m.id < $2
               ORDER BY m.id DESC
               LIMIT $3""",
            match_id,
            before_id,
            limit,
        )
    else:
        rows = await db.fetch(
            """SELECT m.*, u.name as sender_name
               FROM messages m
               JOIN users u ON u.id = m.sender_id
               WHERE m.match_id=$1
               ORDER BY m.id DESC
               LIMIT $2""",
            match_id,
            limit,
        )

    rows_asc = list(reversed(rows))
    return [serialize_msg(r) for r in rows_asc]


@router.post("/{match_id}")
async def send_message(
    match_id: str,
    req: SendMessageRequest,
    user_id: str = Depends(get_current_user_id),
    db: asyncpg.Connection = Depends(get_db),
):
    if not req.text.strip():
        raise HTTPException(status_code=400, detail="Mensagem vazia")

    row = await db.fetchrow(
        "SELECT id FROM matches WHERE id=$1 AND (user1_id=$2 OR user2_id=$3)",
        match_id, user_id, user_id,
    )
    if not row:
        raise HTTPException(status_code=403, detail="Sem permissão")

    await db.execute(
        "INSERT INTO messages (match_id, sender_id, text, reply_to) VALUES ($1, $2, $3, $4)",
        match_id, user_id, req.text.strip(), req.reply_to,
    )

    msg = await db.fetchrow(
        """SELECT m.*, u.name as sender_name FROM messages m
           JOIN users u ON u.id=m.sender_id
           WHERE m.match_id=$1 ORDER BY m.created_at DESC LIMIT 1""",
        match_id,
    )
    msg_dict = serialize_msg(msg)
    msg_payload = {"type": "message", "data": msg_dict}
    await manager.broadcast(match_id, msg_payload)
    await publish_event({"kind": "room_broadcast", "match_id": match_id, "message": msg_payload})
    other = await db.fetchrow(
        "SELECT CASE WHEN user1_id=$1 THEN user2_id ELSE user1_id END AS other_id FROM matches WHERE id=$2",
        user_id, match_id,
    )
    if other:
        await notif_manager.notify(other["other_id"], {"type": "new_message", "match_id": match_id, "preview": msg_dict.get("text", "")})
    return msg_dict


@router.delete("/{match_id}/{message_id}")
async def delete_message(
    match_id: str,
    message_id: int,
    user_id: str = Depends(get_current_user_id),
    db: asyncpg.Connection = Depends(get_db),
):
    row = await db.fetchrow(
        "SELECT id, sender_id FROM messages WHERE id=$1 AND match_id=$2",
        message_id, match_id,
    )
    if not row:
        raise HTTPException(status_code=404, detail="Mensagem não encontrada")
    if row["sender_id"] != user_id:
        raise HTTPException(status_code=403, detail="Sem permissão")

    await db.execute("UPDATE messages SET deleted=TRUE WHERE id=$1", message_id)

    payload = {"type": "message_deleted", "message_id": message_id}
    await manager.broadcast(match_id, payload)
    await publish_event({"kind": "room_broadcast", "match_id": match_id, "message": payload})
    return {"success": True}


async def _other_member(db, match_id: str, user_id: str) -> str | None:
    return await db.fetchval(
        "SELECT CASE WHEN user1_id=$1 THEN user2_id ELSE user1_id END FROM matches WHERE id=$2 AND (user1_id=$1 OR user2_id=$1)",
        user_id, match_id,
    )


async def _ring_outside_chat(pool, match_id: str, user_id: str, msg_type: str, data: dict) -> None:
    """Make calls ring on any screen: push incoming-call / cancel events through the
    per-user notification socket, not only the per-chat room."""
    try:
        async with pool.acquire() as db:
            other_id = await _other_member(db, match_id, user_id)
            if not other_id:
                return
            if msg_type == "call-offer":
                caller = await db.fetchrow("SELECT id, name, photos FROM users WHERE id=$1", user_id)
                photos = _json.loads(caller["photos"]) if caller and caller["photos"] else []
                await notif_manager.notify(other_id, {
                    "type": "incoming_call",
                    "match_id": match_id,
                    "call_type": data.get("callType") or "audio",
                    "caller": {"id": user_id, "name": caller["name"] if caller else "", "photos": photos},
                })
            else:
                await notif_manager.notify(other_id, {"type": "call_cancelled", "match_id": match_id})
    except Exception:
        pass


class CallSignalRequest(BaseModel):
    type: str


@router.post("/{match_id}/call-signal")
async def call_signal_outside_chat(
    match_id: str,
    req: CallSignalRequest,
    user_id: str = Depends(get_current_user_id),
    db: asyncpg.Connection = Depends(get_db),
):
    """Lets the callee decline from the global incoming-call screen (they are not in the chat room)."""
    if req.type not in ("call-reject", "call-busy"):
        raise HTTPException(status_code=400, detail="Sinal inválido")
    if not await _other_member(db, match_id, user_id):
        raise HTTPException(status_code=403, detail="Sem acesso a esta conversa")
    data = {"type": req.type, "from": user_id}
    await manager.forward_to_others(match_id, user_id, data)
    await publish_event({"kind": "room_signal", "match_id": match_id, "sender_id": user_id, "message": data})
    return {"success": True}


@router.websocket("/ws/{match_id}")
async def websocket_chat(
    ws: WebSocket,
    match_id: str,
    token: str = Query(...),
):
    try:
        user_id = decode_token(token)
    except Exception:
        await ws.close(code=4001)
        return

    pool = await get_pool()
    async with pool.acquire() as db:
        row = await db.fetchrow(
            "SELECT id FROM matches WHERE id=$1 AND (user1_id=$2 OR user2_id=$3)",
            match_id, user_id, user_id,
        )
        if not row:
            await ws.close(code=4003)
            return
        try:
            await db.execute("UPDATE users SET last_active_at = NOW() WHERE id = $1", user_id)
        except Exception:
            pass

    await manager.connect(ws, match_id, user_id)
    try:
        while True:
            try:
                raw = await ws.receive_text()
                data = _json.loads(raw)
            except _json.JSONDecodeError:
                continue
            msg_type = data.get("type", "text")

            # ── Call signaling: forward to the other user, do NOT store ──
            if msg_type in SIGNAL_TYPES:
                if msg_type == "mark_read":
                    last_id = data.get("last_id")
                    if last_id:
                        try:
                            async with pool.acquire() as db:
                                await db.execute(
                                    "UPDATE messages SET read_at = NOW() WHERE match_id=$1 AND sender_id != $2 AND id <= $3 AND read_at IS NULL",
                                    match_id, user_id, last_id
                                )
                        except Exception:
                            pass
                data["from"] = user_id
                await manager.forward_to_others(match_id, user_id, data)
                await publish_event({"kind": "room_signal", "match_id": match_id, "sender_id": user_id, "message": data})
                if msg_type in CALL_RING_SIGNALS:
                    await _ring_outside_chat(pool, match_id, user_id, msg_type, data)
                continue

              # ── Reactions ──
            if msg_type == "reaction":
                msg_id = data.get("message_id")
                reaction = data.get("reaction")
                if msg_id:
                    async with pool.acquire() as db:
                        await db.execute("UPDATE messages SET reaction=$1 WHERE id=$2", reaction, msg_id)
                    payload = {"type": "message_reaction", "message_id": msg_id, "reaction": reaction}
                    await manager.broadcast(match_id, payload)
                    await publish_event({"kind": "room_broadcast", "match_id": match_id, "message": payload})
                continue

            # ── Regular text message ──
            text = data.get("text", "").strip()
            reply_to = data.get("reply_to")
            if not text:
                continue

            async with pool.acquire() as db:
                await db.execute(
                    "INSERT INTO messages (match_id, sender_id, text, reply_to) VALUES ($1, $2, $3, $4)",
                    match_id, user_id, text, reply_to,
                )
                msg = await db.fetchrow(
                    """SELECT m.*, u.name as sender_name FROM messages m
                       JOIN users u ON u.id=m.sender_id
                       WHERE m.match_id=$1 ORDER BY m.created_at DESC LIMIT 1""",
                    match_id,
                )
                other = await db.fetchrow(
                    "SELECT CASE WHEN user1_id=$1 THEN user2_id ELSE user1_id END AS other_id FROM matches WHERE id=$2",
                    user_id, match_id,
                )

            msg_payload = {"type": "message", "data": serialize_msg(msg)}
            await manager.broadcast(match_id, msg_payload)
            await publish_event({"kind": "room_broadcast", "match_id": match_id, "message": msg_payload})
            if other:
                await notif_manager.notify(other["other_id"], {"type": "new_message", "match_id": match_id, "preview": text})

    except WebSocketDisconnect:
        manager.disconnect(ws, match_id)
