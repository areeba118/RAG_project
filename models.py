from sqlalchemy import Column, Integer, String, Text, DateTime, Boolean, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True)
    hashed_password = Column(String(255), nullable=True)   # changed: was required, now optional
    auth_provider = Column(String(20), default="local")     # new line
    is_admin = Column(Boolean, default=False)
    is_approved = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    conversations = relationship("Conversation", back_populates="user", cascade="all, delete-orphan")


class Conversation(Base):
    """A named, switchable chat thread. Each user can have many."""
    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True, index=True)
    user_email = Column(String(255), ForeignKey("users.email"), index=True)
    title = Column(String(255), default="New Conversation")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    user = relationship("User", back_populates="conversations")
    messages = relationship("ChatHistory", back_populates="conversation", cascade="all, delete-orphan")


class ChatHistory(Base):
    __tablename__ = "chat_history"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("conversations.id"), index=True, nullable=True)
    user_email = Column(String(255), index=True)
    sender = Column(String(50))  # 'user' or 'bot'
    text = Column(Text)
    # JSON-encoded list of {"source": "<filename>", "page": <int>} — which policy
    # doc/page chunks were retrieved for this answer. Only set on bot messages.
    citations = Column(Text, nullable=True)
    engine = Column(String(50), nullable=True)  # 'local' or 'cloud', set on bot messages
    feedback = Column(String(10), nullable=True)  # 'up' | 'down' | None
    timestamp = Column(DateTime, default=datetime.utcnow)

    conversation = relationship("Conversation", back_populates="messages")


class AuditLog(Base):
    """Tracks every admin action taken against a user account."""
    __tablename__ = "audit_log"

    id = Column(Integer, primary_key=True, index=True)
    actor_email = Column(String(255), index=True)       # admin who performed the action
    action = Column(String(100))                         # e.g. "approve_user", "delete_user"
    target_email = Column(String(255), nullable=True)    # user acted upon
    details = Column(Text, nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow)


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True)
    user_email = Column(String(255), index=True)
    token = Column(String(255), unique=True, index=True)
    expires_at = Column(DateTime)
    used = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class PendingSignup(Base):
    """Holds a signup attempt until the user verifies their email via OTP.

    No row in `users` is created until verification succeeds — this keeps
    abandoned/never-verified signups out of the admin's pending-approval
    queue entirely, rather than showing up as accounts that will never log in.
    """
    __tablename__ = "pending_signups"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, index=True)
    hashed_password = Column(String(255))
    otp_code = Column(String(10))
    otp_expires_at = Column(DateTime)
    attempts = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)


class UserSession(Base):
    """One row per issued JWT so a user can see/revoke active logins (devices)."""
    __tablename__ = "user_sessions"

    id = Column(Integer, primary_key=True, index=True)
    user_email = Column(String(255), index=True)
    jti = Column(String(64), unique=True, index=True)     # token's unique id
    device_info = Column(String(255), nullable=True)      # parsed User-Agent
    ip_address = Column(String(64), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    last_active = Column(DateTime, default=datetime.utcnow)
    revoked = Column(Boolean, default=False)


class PolicyDocument(Base):
    """Tracks every PDF ingested into the policy vectorstore, so the admin
    dashboard can show what's actually searchable instead of admins having
    to guess from the ./documents folder on disk."""
    __tablename__ = "policy_documents"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String(255), unique=True, index=True)
    uploaded_by = Column(String(255), nullable=True)
    chunks = Column(Integer, default=0)
    uploaded_at = Column(DateTime, default=datetime.utcnow)    