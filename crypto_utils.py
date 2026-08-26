"""
Symmetric encryption for chat message content at rest ("encrypted chat logs").

Uses Fernet (AES-128-CBC + HMAC, from the `cryptography` package) so that
the `text` column in chat_history is unreadable to anyone with direct DB
access, while still round-tripping cleanly for the app itself.

Setup:
  pip install cryptography
  # generate a key once and keep it in your .env — losing it means every
  # encrypted message becomes permanently unreadable:
  python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"
  # then in .env:
  CHAT_ENCRYPTION_KEY=<paste the key here>

If CHAT_ENCRYPTION_KEY isn't set, a temporary key is generated at startup
(fine for local dev, NOT fine for production — it changes on every restart).
"""
import os
from cryptography.fernet import Fernet, InvalidToken

_KEY = os.getenv("CHAT_ENCRYPTION_KEY")
if not _KEY:
    _KEY = Fernet.generate_key().decode()
    print(
        "WARNING: CHAT_ENCRYPTION_KEY not set in .env — using a temporary, "
        "randomly generated key for this run.\n"
        "Messages saved now will NOT be decryptable after a restart unless "
        "you copy this into your .env:\n"
        f"CHAT_ENCRYPTION_KEY={_KEY}"
    )

_fernet = Fernet(_KEY.encode() if isinstance(_KEY, str) else _KEY)


def encrypt_text(plaintext: str | None) -> str | None:
    """Encrypts a string for storage. Returns None unchanged (nullable columns)."""
    if plaintext is None:
        return None
    return _fernet.encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_text(ciphertext: str | None) -> str | None:
    """Decrypts a string read from storage.

    Falls back to returning the raw value if it isn't valid ciphertext —
    this keeps old, pre-encryption rows readable instead of erroring out,
    at the cost of not being able to tell "old plaintext" apart from
    "corrupted ciphertext". If you're migrating an existing DB, consider
    running a one-off script to encrypt all existing rows in place instead.
    """
    if ciphertext is None:
        return None
    try:
        return _fernet.decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except (InvalidToken, ValueError):
        return ciphertext