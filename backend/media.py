"""Image compression and local-disk budget helpers shared by profile and chat uploads."""
import io
import os
import time

try:
    from PIL import Image as _PILImage, ImageOps as _PILImageOps
    _PIL_AVAILABLE = True
except ImportError:  # pragma: no cover - Pillow is in requirements.txt
    _PIL_AVAILABLE = False

try:
    # iPhone photos are HEIC/HEIF; without this opener Pillow cannot decode them.
    from pillow_heif import register_heif_opener
    register_heif_opener()
except ImportError:  # pragma: no cover - pillow-heif is in requirements.txt
    pass


def compress_webp(raw: bytes, max_w: int = 600, max_h: int = 800, max_kb: int = 130) -> bytes:
    """Resize to fit max_w×max_h and encode as WebP, stepping quality down until ≤ max_kb.
    Honours the EXIF orientation (phone portraits would otherwise be saved sideways).
    Returns the original bytes if Pillow is missing or the image cannot be decoded."""
    if not _PIL_AVAILABLE:
        return raw
    try:
        img = _PILImage.open(io.BytesIO(raw))
        img = _PILImageOps.exif_transpose(img).convert("RGB")
        img.thumbnail((max_w, max_h), _PILImage.LANCZOS)
        buf = io.BytesIO()
        for quality in (82, 72, 62, 52):
            buf = io.BytesIO()
            img.save(buf, "WEBP", quality=quality, method=4)
            if buf.tell() <= max_kb * 1024:
                break
        return buf.getvalue()
    except Exception:
        return raw


def static_root() -> str:
    """Where uploaded media lives. DATA_DIR (a persistent volume in production) survives
    redeploys; without it we fall back to the app folder, which is wiped on every deploy."""
    base = os.getenv("DATA_DIR", "").strip() or os.path.dirname(os.path.abspath(__file__))
    path = os.path.join(base, "static")
    os.makedirs(path, exist_ok=True)
    return path


def photos_dir() -> str:
    path = os.path.join(static_root(), "photos")
    os.makedirs(path, exist_ok=True)
    return path


def chat_dir() -> str:
    path = os.path.join(static_root(), "chat")
    os.makedirs(path, exist_ok=True)
    return path


_size_cache: dict[str, tuple[float, int]] = {}
_SIZE_CACHE_SECONDS = 60


def dir_size_bytes(path: str, fresh: bool = False) -> int:
    """Total size of files directly in `path`. Cached for a minute: uploads call this often."""
    now = time.time()
    cached = _size_cache.get(path)
    if cached and not fresh and now - cached[0] < _SIZE_CACHE_SECONDS:
        return cached[1]
    total = 0
    if os.path.isdir(path):
        for entry in os.scandir(path):
            try:
                if entry.is_file():
                    total += entry.stat().st_size
            except OSError:
                pass
    _size_cache[path] = (now, total)
    return total


def note_written(path: str, nbytes: int) -> None:
    """Keep the cached size roughly current between full rescans."""
    cached = _size_cache.get(path)
    if cached:
        _size_cache[path] = (cached[0], cached[1] + nbytes)
