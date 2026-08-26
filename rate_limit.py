"""
Cheap per-user rate limiting so one account can't burn through the cloud
inference budget (or hammer the local engine). Uses Redis INCR + EXPIRE,
which is already a dependency of this project (semantic cache).

Fails OPEN if Redis is unreachable — a rate limiter outage should never
take down the whole chatbot.
"""
import os
import redis
from fastapi import HTTPException, status

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
RATE_LIMIT_WINDOW_SECONDS = 3600  # 1 hour sliding window

# Cloud calls cost money -> stricter limit. Local (Ollama) is "free" but we
# still cap it so no single user can monopolize the shared local model.
CLOUD_LIMIT_PER_HOUR = int(os.getenv("CLOUD_RATE_LIMIT_PER_HOUR", "20"))
LOCAL_LIMIT_PER_HOUR = int(os.getenv("LOCAL_RATE_LIMIT_PER_HOUR", "60"))

try:
    _redis_client = redis.Redis.from_url(REDIS_URL, decode_responses=True, socket_connect_timeout=1)
    _redis_client.ping()
except Exception:
    _redis_client = None
    print("Warning: rate limiter could not connect to Redis. Rate limiting is disabled.")


def check_rate_limit(user_email: str, engine: str = "local") -> None:
    if _redis_client is None:
        return

    limit = CLOUD_LIMIT_PER_HOUR if engine == "cloud" else LOCAL_LIMIT_PER_HOUR
    key = f"ratelimit:{engine}:{user_email}"

    try:
        current = _redis_client.incr(key)
        if current == 1:
            _redis_client.expire(key, RATE_LIMIT_WINDOW_SECONDS)
        if current > limit:
            ttl = _redis_client.ttl(key)
            wait_for = f"{ttl}s" if ttl and ttl > 0 else "a few minutes"
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    f"You've hit the {engine} engine limit ({limit} requests/hour). "
                    f"Try again in {wait_for}."
                ),
            )
    except redis.RedisError:
        # Redis hiccup mid-request: don't block the user over it.
        return