import json
import secrets
import asyncio
from datetime import datetime, timedelta
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
import asyncpg
from jose import jwt, JWTError
from database import get_db, cleanup_old_data
from notif_manager import notif_manager
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from config import ADMIN_USER as ADMIN_USERNAME, ADMIN_PASSWORD, ADMIN_ENABLED, SECRET_KEY, ALGORITHM, is_admin_email
from auth_utils import get_current_user_id

router = APIRouter()


async def _sequential(*awaitables):
    """Await queries one by one. An asyncpg connection runs a single query at a time,
    so asyncio.gather() on the same `db` raises "another operation is in progress"."""
    return [await a for a in awaitables]

bearer_scheme = HTTPBearer(auto_error=False)


def get_admin_user(credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme)):
    if not credentials:
        raise HTTPException(status_code=401, detail="Autenticação necessária")
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        if not payload.get("admin"):
            raise HTTPException(status_code=403, detail="Acesso negado")
        return payload
    except JWTError:
        raise HTTPException(status_code=401, detail="Token inválido ou expirado")


class AdminLoginRequest(BaseModel):
    username: str
    password: str


class BroadcastRequest(BaseModel):
    title: str
    message: str


@router.post("/login")
async def admin_login(req: AdminLoginRequest):
    if not ADMIN_ENABLED:
        raise HTTPException(status_code=503, detail="Painel de admin não configurado no servidor")
    if not secrets.compare_digest(req.username, ADMIN_USERNAME) or not secrets.compare_digest(req.password, ADMIN_PASSWORD):
        raise HTTPException(status_code=401, detail="Credenciais inválidas")

    return {"token": _issue_admin_token(req.username)}


def _issue_admin_token(subject: str) -> str:
    return jwt.encode(
        {"admin": True, "sub": subject, "exp": datetime.utcnow() + timedelta(days=1)},
        SECRET_KEY,
        algorithm=ALGORITHM,
    )


@router.post("/session")
async def admin_session_from_account(
    user_id: str = Depends(get_current_user_id),
    db: asyncpg.Connection = Depends(get_db),
):
    """Exchange a normal app session for an admin token when the account's email is an admin email."""
    email = await db.fetchval("SELECT email FROM users WHERE id=$1", user_id)
    if not is_admin_email(email):
        raise HTTPException(status_code=403, detail="Esta conta não tem acesso de administração")
    return {"token": _issue_admin_token(email)}


@router.get("/inbox-counts")
async def inbox_counts(
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
):
    open_tickets, open_reports = await _sequential(
        db.fetchval("SELECT COUNT(*) FROM support_tickets WHERE status='open'"),
        db.fetchval("SELECT COUNT(*) FROM reports WHERE status='open'"),
    )
    return {"open_tickets": open_tickets, "open_reports": open_reports}


# ── Ajuda (support tickets) ───────────────────────────────────────────────────

class ReplyRequest(BaseModel):
    reply: str


def _iso(d: dict, *keys: str) -> dict:
    for k in keys:
        if d.get(k) is not None:
            d[k] = d[k].isoformat()
    return d


def _first_photo(raw) -> str:
    try:
        photos = json.loads(raw) if raw else []
        return photos[0] if photos else ""
    except Exception:
        return ""


@router.get("/support")
async def list_support_tickets(
    status: str = "open",
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
):
    where = "" if status == "all" else "WHERE t.status = $1"
    args = [] if status == "all" else [status]
    rows = await db.fetch(
        f"""SELECT t.id, t.subject, t.message, t.status, t.admin_reply, t.replied_at, t.created_at,
                   u.id AS user_id, u.name, u.email, u.photos
            FROM support_tickets t JOIN users u ON u.id = t.user_id
            {where}
            ORDER BY (t.status = 'open') DESC, t.created_at DESC
            LIMIT 200""",
        *args,
    )
    out = []
    for r in rows:
        d = dict(r)
        d["photo"] = _first_photo(d.pop("photos"))
        out.append(_iso(d, "created_at", "replied_at"))
    return out


@router.post("/support/{ticket_id}/reply")
async def reply_support_ticket(
    ticket_id: int,
    req: ReplyRequest,
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
):
    reply = req.reply.strip()
    if not 2 <= len(reply) <= 2000:
        raise HTTPException(status_code=400, detail="A resposta deve ter entre 2 e 2000 caracteres")
    row = await db.fetchrow(
        """UPDATE support_tickets SET admin_reply=$1, replied_at=NOW(), status='closed'
           WHERE id=$2 RETURNING user_id, subject""",
        reply, ticket_id,
    )
    if not row:
        raise HTTPException(status_code=404, detail="Pedido não encontrado")
    try:
        await notif_manager.notify(row["user_id"], {
            "type": "support_reply",
            "ticket_id": ticket_id,
            "title": "Resposta da equipa AngoTinder",
            "message": reply[:160],
        })
    except Exception:
        pass
    return {"success": True}


@router.post("/support/{ticket_id}/status")
async def set_support_status(
    ticket_id: int,
    status: str,
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
):
    if status not in ("open", "closed"):
        raise HTTPException(status_code=400, detail="Estado inválido")
    res = await db.execute("UPDATE support_tickets SET status=$1 WHERE id=$2", status, ticket_id)
    if res.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Pedido não encontrado")
    return {"success": True}


# ── Denúncias (reports) ───────────────────────────────────────────────────────

@router.get("/reports")
async def list_reports(
    status: str = "open",
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
):
    where = "" if status == "all" else "WHERE r.status = $1"
    args = [] if status == "all" else [status]
    rows = await db.fetch(
        f"""SELECT r.id, r.reason, r.details, r.status, r.created_at, r.resolved_at,
                   rep.id AS reporter_id, rep.name AS reporter_name,
                   tgt.id AS reported_id, tgt.name AS reported_name, tgt.email AS reported_email,
                   tgt.photos AS reported_photos,
                   (SELECT COUNT(*) FROM reports x WHERE x.reported_id = r.reported_id) AS total_reports
            FROM reports r
            JOIN users rep ON rep.id = r.reporter_id
            JOIN users tgt ON tgt.id = r.reported_id
            {where}
            ORDER BY (r.status = 'open') DESC, r.created_at DESC
            LIMIT 200""",
        *args,
    )
    out = []
    for r in rows:
        d = dict(r)
        d["reported_photo"] = _first_photo(d.pop("reported_photos"))
        out.append(_iso(d, "created_at", "resolved_at"))
    return out


@router.post("/reports/{report_id}/resolve")
async def resolve_report(
    report_id: int,
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
):
    res = await db.execute(
        "UPDATE reports SET status='resolved', resolved_at=NOW() WHERE id=$1", report_id
    )
    if res.endswith(" 0"):
        raise HTTPException(status_code=404, detail="Denúncia não encontrada")
    return {"success": True}


@router.get("/stats")
async def get_stats(
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
):
    (
        total_users,
        verified_users,
        total_matches,
        total_messages,
        total_swipes,
        right_swipes,
        users_today,
        matches_today,
        messages_today,
        swipes_today,
        active_24h,
        top_locations,
    ) = await _sequential(
        db.fetchval("SELECT COUNT(*) FROM users"),
        db.fetchval("SELECT COUNT(*) FROM users WHERE is_verified = 1"),
        db.fetchval("SELECT COUNT(*) FROM matches"),
        db.fetchval("SELECT COUNT(*) FROM messages"),
        db.fetchval("SELECT COUNT(*) FROM swipes"),
        db.fetchval("SELECT COUNT(*) FROM swipes WHERE direction IN ('right','super')"),
        db.fetchval("SELECT COUNT(*) FROM users WHERE created_at >= NOW() - INTERVAL '24 hours'"),
        db.fetchval("SELECT COUNT(*) FROM matches WHERE created_at >= NOW() - INTERVAL '24 hours'"),
        db.fetchval("SELECT COUNT(*) FROM messages WHERE created_at >= NOW() - INTERVAL '24 hours'"),
        db.fetchval("SELECT COUNT(*) FROM swipes WHERE created_at >= NOW() - INTERVAL '24 hours'"),
        db.fetchval(
            """SELECT COUNT(DISTINCT sender_id) FROM messages
               WHERE created_at >= NOW() - INTERVAL '24 hours'"""
        ),
        db.fetch(
            """SELECT location, COUNT(*) as cnt FROM users
               GROUP BY location ORDER BY cnt DESC LIMIT 6"""
        ),
    )

    online_users = notif_manager.online_count()

    right_rate = round((right_swipes / total_swipes * 100) if total_swipes else 0, 1)
    match_rate = round((total_matches / (right_swipes / 2) * 100) if right_swipes >= 2 else 0, 1)

    return {
        "total_users": total_users,
        "verified_users": verified_users,
        "total_matches": total_matches,
        "total_messages": total_messages,
        "total_swipes": total_swipes,
        "right_swipes": right_swipes,
        "right_swipe_rate": right_rate,
        "match_rate": match_rate,
        "users_today": users_today,
        "matches_today": matches_today,
        "messages_today": messages_today,
        "swipes_today": swipes_today,
        "active_users_24h": active_24h,
        "online_users": online_users,
        "top_locations": [{"location": r["location"], "count": r["cnt"]} for r in top_locations],
    }


@router.get("/users")
async def get_all_users(
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
    search: str = "",
    page: int = 1,
    gender: str = "",
    verified: str = "",
    location: str = "",
):
    limit = 50
    offset = (page - 1) * limit

    conditions = []
    params: list = []

    if search:
        params.append(f"%{search}%")
        conditions.append(f"(name ILIKE ${len(params)} OR email ILIKE ${len(params)})")

    if gender:
        params.append(gender)
        conditions.append(f"gender = ${len(params)}")

    if verified == "yes":
        conditions.append("is_verified = 1")
    elif verified == "no":
        conditions.append("is_verified = 0")

    if location:
        params.append(f"%{location}%")
        conditions.append(f"location ILIKE ${len(params)}")

    where = ("WHERE " + " AND ".join(conditions)) if conditions else ""

    count_params = params[:]
    params += [limit, offset]

    rows, total = await _sequential(
        db.fetch(
            f"""SELECT u.id, u.name, u.email, u.age, u.location, u.gender,
                       u.is_verified, u.photos, u.created_at,
                       (SELECT COUNT(*) FROM matches WHERE user1_id=u.id OR user2_id=u.id) as match_count,
                       (SELECT COUNT(*) FROM messages WHERE sender_id=u.id) as message_count
                FROM users u {where}
                ORDER BY u.created_at DESC
                LIMIT ${len(params)-1} OFFSET ${len(params)}""",
            *params,
        ),
        db.fetchval(f"SELECT COUNT(*) FROM users {where}", *count_params),
    )

    users = []
    for row in rows:
        d = dict(row)
        d["photos"] = json.loads(d["photos"]) if d.get("photos") else []
        if d.get("created_at") and not isinstance(d["created_at"], str):
            d["created_at"] = d["created_at"].isoformat()
        users.append(d)

    return {"users": users, "total": total, "page": page, "pages": max(1, (total + limit - 1) // limit)}


@router.get("/users/{user_id}")
async def get_user_detail(
    user_id: str,
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
):
    row = await db.fetchrow("SELECT * FROM users WHERE id = $1", user_id)
    if not row:
        raise HTTPException(status_code=404, detail="Utilizador não encontrado")

    d = dict(row)
    d.pop("password_hash", None)
    d["photos"] = json.loads(d["photos"]) if d.get("photos") else []
    d["interests"] = json.loads(d["interests"]) if d.get("interests") else []
    if d.get("created_at") and not isinstance(d["created_at"], str):
        d["created_at"] = d["created_at"].isoformat()

    match_count, msg_count, swipe_count = await _sequential(
        db.fetchval("SELECT COUNT(*) FROM matches WHERE user1_id=$1 OR user2_id=$1", user_id),
        db.fetchval("SELECT COUNT(*) FROM messages WHERE sender_id=$1", user_id),
        db.fetchval("SELECT COUNT(*) FROM swipes WHERE swiper_id=$1", user_id),
    )
    d["match_count"] = match_count
    d["message_count"] = msg_count
    d["swipe_count"] = swipe_count
    d["is_online"] = notif_manager.is_online(user_id)
    return d


@router.post("/users/{user_id}/verify")
async def verify_user(
    user_id: str,
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
):
    row = await db.fetchrow("SELECT id FROM users WHERE id = $1", user_id)
    if not row:
        raise HTTPException(status_code=404, detail="Utilizador não encontrado")
    await db.execute("UPDATE users SET is_verified = 1 WHERE id = $1", user_id)
    return {"success": True}


@router.post("/users/{user_id}/unverify")
async def unverify_user(
    user_id: str,
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
):
    row = await db.fetchrow("SELECT id FROM users WHERE id = $1", user_id)
    if not row:
        raise HTTPException(status_code=404, detail="Utilizador não encontrado")
    await db.execute("UPDATE users SET is_verified = 0 WHERE id = $1", user_id)
    return {"success": True}


@router.delete("/users/{user_id}")
async def delete_user(
    user_id: str,
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
):
    row = await db.fetchrow("SELECT id FROM users WHERE id = $1", user_id)
    if not row:
        raise HTTPException(status_code=404, detail="Utilizador não encontrado")

    match_ids = await db.fetch(
        "SELECT id FROM matches WHERE user1_id = $1 OR user2_id = $1", user_id
    )
    for m in match_ids:
        await db.execute("DELETE FROM messages WHERE match_id = $1", m["id"])
    await db.execute("DELETE FROM matches WHERE user1_id = $1 OR user2_id = $1", user_id)
    await db.execute("DELETE FROM swipes WHERE swiper_id = $1 OR swiped_id = $1", user_id)
    # Clean up blocks and reports involving this user
    await db.execute("DELETE FROM blocks WHERE blocker_id = $1 OR blocked_id = $1", user_id)
    await db.execute("DELETE FROM reports WHERE reporter_id = $1 OR reported_id = $1", user_id)
    await db.execute("DELETE FROM users WHERE id = $1", user_id)
    return {"success": True}


@router.delete("/matches/{match_id}")
async def delete_match(
    match_id: str,
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
):
    row = await db.fetchrow("SELECT id FROM matches WHERE id = $1", match_id)
    if not row:
        raise HTTPException(status_code=404, detail="Match não encontrado")
    await db.execute("DELETE FROM messages WHERE match_id = $1", match_id)
    await db.execute("DELETE FROM matches WHERE id = $1", match_id)
    return {"success": True}


@router.post("/broadcast")
async def send_broadcast(
    req: BroadcastRequest,
    _admin=Depends(get_admin_user),
):
    await notif_manager.broadcast_all({
        "type": "admin_broadcast",
        "title": req.title,
        "message": req.message,
    })
    return {"success": True}


@router.get("/matches")
async def get_all_matches(
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
    page: int = 1,
):
    limit = 30
    offset = (page - 1) * limit

    rows, total = await _sequential(
        db.fetch(
            """SELECT m.id, m.created_at,
                      u1.name as user1_name, u1.email as user1_email, u1.photos as user1_photos,
                      u2.name as user2_name, u2.email as user2_email, u2.photos as user2_photos,
                      (SELECT COUNT(*) FROM messages WHERE match_id = m.id) as message_count
               FROM matches m
               JOIN users u1 ON u1.id = m.user1_id
               JOIN users u2 ON u2.id = m.user2_id
               ORDER BY m.created_at DESC
               LIMIT $1 OFFSET $2""",
            limit, offset,
        ),
        db.fetchval("SELECT COUNT(*) FROM matches"),
    )

    result = []
    for row in rows:
        d = dict(row)
        if d.get("created_at") and not isinstance(d["created_at"], str):
            d["created_at"] = d["created_at"].isoformat()
        d["user1_photos"] = json.loads(d["user1_photos"]) if d.get("user1_photos") else []
        d["user2_photos"] = json.loads(d["user2_photos"]) if d.get("user2_photos") else []
        result.append(d)

    return {"matches": result, "total": total, "page": page, "pages": max(1, (total + limit - 1) // limit)}


@router.get("/activity")
async def get_recent_activity(
    db: asyncpg.Connection = Depends(get_db),
    _admin=Depends(get_admin_user),
):
    """Últimas 20 ações: registos, matches e mensagens."""
    users_recent, matches_recent, msgs_recent = await _sequential(
        db.fetch(
            """SELECT 'register' as type, u.name, u.email, u.created_at as ts
               FROM users u ORDER BY u.created_at DESC LIMIT 10"""
        ),
        db.fetch(
            """SELECT 'match' as type,
                      u1.name || ' ↔ ' || u2.name as name,
                      '' as email,
                      m.created_at as ts
               FROM matches m
               JOIN users u1 ON u1.id = m.user1_id
               JOIN users u2 ON u2.id = m.user2_id
               ORDER BY m.created_at DESC LIMIT 10"""
        ),
        db.fetch(
            """SELECT 'message' as type,
                      u.name,
                      '' as email,
                      msg.created_at as ts
               FROM messages msg
               JOIN users u ON u.id = msg.sender_id
               ORDER BY msg.created_at DESC LIMIT 10"""
        ),
    )

    all_events = []
    for r in list(users_recent) + list(matches_recent) + list(msgs_recent):
        d = dict(r)
        if d.get("ts") and not isinstance(d["ts"], str):
            d["ts"] = d["ts"].isoformat()
        all_events.append(d)

    all_events.sort(key=lambda x: x.get("ts", ""), reverse=True)
    return all_events[:30]


@router.post("/cleanup")
async def manual_cleanup(_admin=Depends(get_admin_user)):
    """Limpeza manual — remove OTPs expirados, swipes antigos e mensagens excedentes."""
    result = await cleanup_old_data()
    return {"success": True, "result": result}
