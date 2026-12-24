"""
Central configuration — every environment-driven setting lives here so the rest
of the codebase never reads os.environ directly and never hardcodes a secret.
"""
import os
import secrets
import sys

_MISSING: list[str] = []


def _required(name: str) -> str:
    val = os.getenv(name, "").strip()
    if not val:
        _MISSING.append(name)
    return val


def _optional(name: str, default: str = "") -> str:
    return os.getenv(name, default).strip()


# ── Core secrets ──────────────────────────────────────────────────────────────
# SECRET_KEY signs every user JWT. If it is not provided we generate a random
# one for this process: tokens still cannot be forged with a known default, but
# every restart invalidates existing sessions — which is the nudge to set it.
SECRET_KEY: str = os.getenv("SECRET_KEY", "").strip()
_SECRET_KEY_IS_EPHEMERAL = False
if not SECRET_KEY:
    SECRET_KEY = secrets.token_urlsafe(48)
    _SECRET_KEY_IS_EPHEMERAL = True

ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_DAYS = int(_optional("ACCESS_TOKEN_EXPIRE_DAYS", "30") or "30")

# ── Database ──────────────────────────────────────────────────────────────────
DATABASE_URL: str = _optional("DATABASE_URL")

# ── Admin panel ───────────────────────────────────────────────────────────────
# No hardcoded fallback. If either is unset, admin login is disabled (503).
ADMIN_USER: str = _optional("ADMIN_USER")
ADMIN_PASSWORD: str = _optional("ADMIN_PASSWORD")
ADMIN_ENABLED: bool = bool(ADMIN_USER and ADMIN_PASSWORD)

# App accounts (by email) that get the admin panel and the support inbox inside the
# normal app, without the separate admin password. Comma-separated; override via env.
ADMIN_EMAILS: frozenset[str] = frozenset(
    e.strip().lower()
    for e in _optional("ADMIN_EMAILS", "felibarata03@gmail.com").split(",")
    if e.strip()
)


def is_admin_email(email: str | None) -> bool:
    return bool(email) and email.strip().lower() in ADMIN_EMAILS

# ── CORS ──────────────────────────────────────────────────────────────────────
_DEFAULT_ORIGINS = [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    "https://angotinder.netlify.app",
    "https://fbarata03.github.io",
    "https://angotinder.me",
    "https://www.angotinder.me",
]
_EXTRA_ORIGINS = [o.strip() for o in _optional("ALLOWED_ORIGINS").split(",") if o.strip()]
ALLOWED_ORIGINS: list[str] = list(dict.fromkeys(_DEFAULT_ORIGINS + _EXTRA_ORIGINS))

# ── Third-party (all optional; features degrade gracefully when unset) ─────────
CLOUDINARY_CLOUD_NAME = _optional("CLOUDINARY_CLOUD_NAME")
CLOUDINARY_API_KEY = _optional("CLOUDINARY_API_KEY")
CLOUDINARY_API_SECRET = _optional("CLOUDINARY_API_SECRET")
CLOUDINARY_ENABLED = bool(CLOUDINARY_CLOUD_NAME)

AT_USERNAME = _optional("AT_USERNAME")
AT_API_KEY = _optional("AT_API_KEY")
SMS_ENABLED = bool(AT_USERNAME and AT_API_KEY)

GOOGLE_CLIENT_ID = _optional("GOOGLE_CLIENT_ID")  # for token audience verification

# ── Feature tuning ────────────────────────────────────────────────────────────
LEFT_SWIPE_COOLDOWN_DAYS = int(_optional("LEFT_SWIPE_COOLDOWN_DAYS", "7") or "7")
SWIPE_RECYCLE_DAYS = int(_optional("SWIPE_RECYCLE_DAYS", "0") or "0")
DAILY_SUPER_LIKES = int(_optional("DAILY_SUPER_LIKES", "1") or "1")
BOOST_DURATION_MINUTES = int(_optional("BOOST_DURATION_MINUTES", "30") or "30")
IS_PRODUCTION = _optional("ENV", "development").lower() in ("production", "prod")


def log_startup_warnings() -> None:
    """Print a visible summary of anything missing. Called once on startup."""
    if _SECRET_KEY_IS_EPHEMERAL:
        msg = "[config] SECRET_KEY não definido — a usar chave aleatória temporária (sessões caem a cada reinício)."
        if IS_PRODUCTION:
            print("[config] ERRO: SECRET_KEY é obrigatório em produção.", file=sys.stderr)
        print(msg, file=sys.stderr)
    if not ADMIN_ENABLED:
        print("[config] ADMIN_USER/ADMIN_PASSWORD não definidos — painel de admin desativado.", file=sys.stderr)
    if not DATABASE_URL:
        print("[config] AVISO: DATABASE_URL não definido.", file=sys.stderr)
    if not SMS_ENABLED:
        print("[config] SMS (Africa's Talking) não configurado — login por telefone indisponível.", file=sys.stderr)
    if not CLOUDINARY_ENABLED:
        print("[config] Cloudinary não configurado — fotos guardadas em disco local.", file=sys.stderr)
