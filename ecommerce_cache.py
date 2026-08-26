"""
Redis cache for e-commerce table data.

This is a plain read-side cache, not a source of truth — MySQL
(globaltech_ecommerce) always stays the real data. Every time an admin
re-imports data via ecommerce_import.py, the affected table's cache
entry is overwritten here with whatever was just written to MySQL, so
the two never drift out of sync.

Fails OPEN if Redis is unreachable, same as rate_limit.py — caching
being down should never break the actual import or block reads; callers
just fall back to querying MySQL directly.
"""
import os
import json
import decimal
from datetime import datetime, date

import redis

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
# How long a cached table snapshot is trusted before it's considered stale.
# Re-importing refreshes it immediately regardless of this TTL.
CACHE_TTL_SECONDS = int(os.getenv("ECOMMERCE_CACHE_TTL_SECONDS", "3600"))
CACHE_KEY_PREFIX = "ecommerce:table:"

try:
    _redis_client = redis.Redis.from_url(REDIS_URL, decode_responses=True, socket_connect_timeout=2)
    _redis_client.ping()
except Exception:
    _redis_client = None
    print("Warning: ecommerce_cache could not connect to Redis. Caching is disabled; "
          "reads will fall back to MySQL every time.")


def _json_safe(value):
    if isinstance(value, decimal.Decimal):
        return float(value)
    if isinstance(value, (datetime, date)):
        return value.isoformat()
    return value


def cache_table(table_name: str, rows: list[dict]) -> None:
    """Overwrites the cached snapshot of one table with `rows`.

    Best-effort: a Redis write failure is logged and swallowed rather
    than raised, so a cache hiccup never rolls back or fails an import
    that has already been committed to MySQL.
    """
    if _redis_client is None:
        return
    try:
        payload = json.dumps([{k: _json_safe(v) for k, v in row.items()} for row in rows])
        _redis_client.set(f"{CACHE_KEY_PREFIX}{table_name}", payload, ex=CACHE_TTL_SECONDS)
    except Exception as e:
        print(f"Warning: failed to cache table '{table_name}' in Redis: {e}")


def get_cached_table(table_name: str) -> list[dict] | None:
    """Returns cached rows for `table_name`, or None if there's no cache
    entry (expired, never populated, or Redis unavailable) — callers
    should treat None as 'go query MySQL', not as 'table is empty'.
    """
    if _redis_client is None:
        return None
    try:
        raw = _redis_client.get(f"{CACHE_KEY_PREFIX}{table_name}")
        return json.loads(raw) if raw else None
    except Exception as e:
        print(f"Warning: failed to read cached table '{table_name}' from Redis: {e}")
        return None


def clear_table_cache(table_name: str) -> None:
    if _redis_client is None:
        return
    try:
        _redis_client.delete(f"{CACHE_KEY_PREFIX}{table_name}")
    except Exception:
        pass


def clear_all_ecommerce_cache() -> None:
    if _redis_client is None:
        return
    try:
        for key in _redis_client.scan_iter(f"{CACHE_KEY_PREFIX}*"):
            _redis_client.delete(key)
    except Exception:
        pass


def refresh_table_cache(session, model) -> list[dict]:
    """Re-queries every row currently in `model`'s MySQL table and
    overwrites that table's Redis entry to match.

    Shared by ecommerce_import.py (after a bulk Excel replace) and
    ecommerce_admin.py (after a single-row create/update/delete) so both
    write paths keep the cache correct the same way — a stale cache is
    worse than no cache once reads start trusting it.

    Returns the rows as plain JSON-safe dicts in case the caller also
    wants them (avoids a second query).
    """
    table_name = model.__tablename__
    columns = [c.name for c in model.__table__.columns]
    rows = session.query(model).all()
    plain_rows = [{col: getattr(row, col) for col in columns} for row in rows]
    cache_table(table_name, plain_rows)
    return plain_rows