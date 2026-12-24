"""User-facing help requests. Admins read and answer them in routes/admin.py."""
import asyncpg
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, field_validator

from auth_utils import get_current_user_id
from config import ADMIN_EMAILS
from database import get_db
from notif_manager import notif_manager

router = APIRouter()

MAX_OPEN_TICKETS = 5


class TicketRequest(BaseModel):
    subject: str
    message: str

    @field_validator("subject")
    @classmethod
    def validate_subject(cls, v: str) -> str:
        v = v.strip()
        if not 3 <= len(v) <= 120:
            raise ValueError("O assunto deve ter entre 3 e 120 caracteres")
        return v

    @field_validator("message")
    @classmethod
    def validate_message(cls, v: str) -> str:
        v = v.strip()
        if not 10 <= len(v) <= 2000:
            raise ValueError("A mensagem deve ter entre 10 e 2000 caracteres")
        return v


def serialize_ticket(row) -> dict:
    d = dict(row)
    for key in ("created_at", "replied_at"):
        if d.get(key) is not None:
            d[key] = d[key].isoformat()
    return d


@router.post("/")
async def create_ticket(
    req: TicketRequest,
    user_id: str = Depends(get_current_user_id),
    db: asyncpg.Connection = Depends(get_db),
):
    open_count = await db.fetchval(
        "SELECT COUNT(*) FROM support_tickets WHERE user_id=$1 AND status='open'", user_id
    )
    if open_count >= MAX_OPEN_TICKETS:
        raise HTTPException(
            status_code=429,
            detail="Já tens vários pedidos em aberto. Aguarda a nossa resposta antes de enviar outro.",
        )

    row = await db.fetchrow(
        """INSERT INTO support_tickets (user_id, subject, message)
           VALUES ($1, $2, $3)
           RETURNING id, subject, message, status, admin_reply, replied_at, created_at""",
        user_id, req.subject, req.message,
    )

    # Real-time ping to every admin account that is online.
    if ADMIN_EMAILS:
        admin_rows = await db.fetch(
            "SELECT id FROM users WHERE lower(email) = ANY($1::text[])", list(ADMIN_EMAILS)
        )
        name = await db.fetchval("SELECT name FROM users WHERE id=$1", user_id)
        for admin in admin_rows:
            try:
                await notif_manager.notify(admin["id"], {
                    "type": "support_ticket",
                    "ticket_id": row["id"],
                    "name": name or "Utilizador",
                    "subject": req.subject,
                })
            except Exception:
                pass

    return serialize_ticket(row)


@router.get("/mine")
async def my_tickets(
    user_id: str = Depends(get_current_user_id),
    db: asyncpg.Connection = Depends(get_db),
):
    rows = await db.fetch(
        """SELECT id, subject, message, status, admin_reply, replied_at, created_at
           FROM support_tickets WHERE user_id=$1
           ORDER BY created_at DESC LIMIT 50""",
        user_id,
    )
    return [serialize_ticket(r) for r in rows]
