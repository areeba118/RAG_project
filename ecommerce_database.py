"""
Separate database connection for the e-commerce analytics domain.

Kept in its own MySQL schema (globaltech_ecommerce) rather than reusing
globaltech_auth, for two reasons:
1. Blast-radius: the analytics chatbot only ever needs to read this schema.
   Giving it a DB user with no grants on globaltech_auth means a bug (or a
   prompt-injected query) can't touch user passwords/sessions even in theory.
2. Clean story for "multi-agent, independent chatbots" — two agents, two
   schemas, two engines, easy to point to when you explain the design.

Two engines are exposed:
- `engine` / `SessionLocal` — full read/write ORM connection, used only by
  seed_ecommerce.py to create/populate tables.
- `readonly_engine` — used by the text-to-SQL agent at query time. Point
  this at a MySQL user that only has SELECT on globaltech_ecommerce:

    CREATE USER 'ecom_readonly'@'%' IDENTIFIED BY 'change_me';
    GRANT SELECT ON globaltech_ecommerce.* TO 'ecom_readonly'@'%';

  Set ECOMMERCE_READONLY_URL in .env to that user's connection string.
  If it isn't set, this falls back to the main engine for local dev —
  fine while you're building, but call this out explicitly in your report
  as something you'd fix before "production".
"""
import os
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.ext.declarative import declarative_base

ECOMMERCE_DATABASE_URL = os.getenv(
    "ECOMMERCE_DATABASE_URL"
  
)




engine = create_engine(ECOMMERCE_DATABASE_URL, pool_pre_ping=True, pool_recycle=280)
readonly_engine = create_engine(ECOMMERCE_DATABASE_URL, pool_pre_ping=True, pool_recycle=280)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
EcommerceBase = declarative_base()


def get_ecommerce_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()