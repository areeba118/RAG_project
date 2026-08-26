"""
Separate PostgreSQL schema for the clothing-search project -- lives inside
the same Supabase project as globaltech_ecommerce, but in its own schema
(clothing_search) so it stays cleanly separated, same spirit as having its
own MySQL database before.

The clothing_search schema must already exist in Supabase (created once
via the SQL Editor: CREATE SCHEMA clothing_search;). SQLAlchemy will then
create the `products` table inside that schema automatically the first
time the scraper runs (via Base.metadata.create_all in clothing_models.py).
"""
import os
from sqlalchemy import create_engine, MetaData
from sqlalchemy.orm import sessionmaker
from sqlalchemy.ext.declarative import declarative_base

DATABASE_URL = os.getenv("CLOTHING_DATABASE_URL")

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,
    pool_recycle=280,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# schema="clothing_search" tells every model using this Base to live in
# that schema instead of Postgres's default "public" one.
metadata = MetaData(schema="clothing_search")
Base = declarative_base(metadata=metadata)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()