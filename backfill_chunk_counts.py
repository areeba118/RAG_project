"""
One-off script: fixes the `chunks` count for PolicyDocument rows that were
auto-backfilled by list_policy_documents() in api.py before tracking existed
(those rows were created with chunks=0 since re-chunking on every dashboard
load would be wasteful).

This script re-loads and re-splits each affected PDF using the EXACT SAME
splitter settings as api.py's /upload-policy/ endpoint, purely to COUNT how
many chunks it produces — then writes that number back to the DB.

IMPORTANT — this is safe and non-destructive:
  - Does NOT touch the Chroma vectorstore (no re-embedding, no deletion).
  - Does NOT delete or recreate any PolicyDocument rows.
  - Does NOT touch users, chat history, sessions, or any other table.
  - Only updates the `chunks` integer column on existing rows where it's 0.

Run once from your backend project root (same folder as api.py):
    python backfill_chunk_counts.py

Safe to re-run — it only processes rows where chunks == 0, so anything
already fixed (or freshly uploaded through the UI) is skipped automatically.
"""
import os

from langchain_community.document_loaders import PyPDFLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter

from database import SessionLocal
import models

DOCS_DIR = "./documents"

# Must match the splitter settings used in api.py's upload_and_ingest_policy,
# so the counts line up with what real uploads would report.
text_splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=150)


def main():
    db = SessionLocal()
    try:
        docs = db.query(models.PolicyDocument).filter(models.PolicyDocument.chunks == 0).all()

        if not docs:
            print("Nothing to backfill — every document already has a chunk count.")
            return

        print(f"Found {len(docs)} document(s) with an unknown chunk count.\n")

        updated = 0
        for doc in docs:
            file_path = os.path.join(DOCS_DIR, doc.filename)
            if not os.path.isfile(file_path):
                print(f"  ⚠ Skipping {doc.filename} — file not found in {DOCS_DIR}/")
                continue

            try:
                pages = PyPDFLoader(file_path).load()
                chunks = text_splitter.split_documents(pages)
            except Exception as e:
                print(f"  ⚠ Skipping {doc.filename} — failed to read/split: {e}")
                continue

            doc.chunks = len(chunks)
            updated += 1
            print(f"  ✓ {doc.filename}: {len(chunks)} chunks")

        db.commit()
        print(f"\nDone. Updated {updated}/{len(docs)} document(s).")
    finally:
        db.close()


if __name__ == "__main__":
    main()