"""
One-off script: creates the first admin account after a fresh/empty DB.
Run once: python seed_admin.py
Safe to delete after running.
"""
from dotenv import load_dotenv
load_dotenv()

from database import SessionLocal, engine
import models
import auth

# Table might not exist yet on a truly fresh DB — make sure it does.
models.Base.metadata.create_all(bind=engine)

ADMIN_EMAIL = "admin@globaltech.com"
ADMIN_PASSWORD = "Admin@2026"  # meets your own policy: capital + special char

db = SessionLocal()
try:
    existing = db.query(models.User).filter(models.User.email == ADMIN_EMAIL).first()
    if existing:
        print(f"{ADMIN_EMAIL} already exists — skipping.")
    else:
        admin = models.User(
            email=ADMIN_EMAIL,
            hashed_password=auth.get_password_hash(ADMIN_PASSWORD),
            is_admin=True,
            is_approved=True,
        )
        db.add(admin)
        db.commit()
        print(f"Created admin: {ADMIN_EMAIL} / {ADMIN_PASSWORD}")
finally:
    db.close()