"""
Conversation storage for the e-commerce analytics agent.

Lives in the SAME database as the policy chatbot's tables (globaltech_auth)
even though the data it *queries* lives in globaltech_ecommerce — these
tables just record "what did this user ask, and what did we answer",
which is account/activity data, not product data. Mirrors
models.Conversation / models.ChatHistory closely on purpose so the two
independent agents still feel like one coherent app.
"""
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base


class EcommerceConversation(Base):
    __tablename__ = "ecommerce_conversations"

    id = Column(Integer, primary_key=True, index=True)
    user_email = Column(String(255), ForeignKey("users.email"), index=True)
    title = Column(String(255), default="New Analysis")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    messages = relationship(
        "EcommerceChatHistory", back_populates="conversation", cascade="all, delete-orphan"
    )


class EcommerceChatHistory(Base):
    __tablename__ = "ecommerce_chat_history"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("ecommerce_conversations.id"), index=True)
    user_email = Column(String(255), index=True)
    sender = Column(String(50))                     # 'user' or 'bot'
    text = Column(Text)                              # user question OR the bot's NL answer
    sql_query = Column(Text, nullable=True)           # SQL actually executed (bot messages only)
    result_preview = Column(Text, nullable=True)      # JSON-encoded first N rows, to re-render the table later
    timestamp = Column(DateTime, default=datetime.utcnow)

    conversation = relationship("EcommerceConversation", back_populates="messages")


class EcommerceQueryLog(Base):
    """Every text-to-SQL attempt — successful, rejected by sql_guard, or
    failed to execute. This is separate from EcommerceChatHistory (which
    only stores the bot's final natural-language answer): this table
    captures the SQL-generation step itself, including attempts nobody
    ever saw a clean answer for, so nothing gets lost. This is the table
    you point a supervisor at to answer "how reliable is this, really?"
    """
    __tablename__ = "ecommerce_query_log"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("ecommerce_conversations.id"), nullable=True, index=True)
    user_email = Column(String(255), index=True)
    question = Column(Text)
    generated_sql = Column(Text, nullable=True)   # raw SQL from the LLM, before sql_guard touches it
    safe_sql = Column(Text, nullable=True)         # sql_guard's cleaned/limited version (null if rejected)
    status = Column(String(20), index=True)        # 'success' | 'rejected' | 'error'
    error_detail = Column(Text, nullable=True)     # rejection reason or execution error, truncated
    row_count = Column(Integer, nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow, index=True)
class LocalConversation(Base):
    __tablename__ = "local_conversations" # or whatever table name you prefer

    id = Column(Integer, primary_key=True, index=True)
    user_email = Column(String(255), index=True, nullable=False)
    title = Column(String(255), default="New Analysis")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class LocalChatHistory(Base):
    __tablename__ = "local_chat_history"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, index=True, nullable=False)
    user_email = Column(String(255), index=True, nullable=False)
    sender = Column(String(20), nullable=False) # 'user' or 'bot'
    text = Column(Text, nullable=False)
    sql_query = Column(Text, nullable=True)
    result_preview = Column(Text, nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow)


class LocalQueryLog(Base):
    __tablename__ = "local_query_logs"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, index=True, nullable=True)
    user_email = Column(String(255), index=True, nullable=False)
    question = Column(Text, nullable=False)
    status = Column(String(50), nullable=False)
    generated_sql = Column(Text, nullable=True)
    safe_sql = Column(Text, nullable=True)
    error_detail = Column(Text, nullable=True)
    row_count = Column(Integer, nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow)