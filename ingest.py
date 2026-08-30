import os
from dotenv import load_dotenv
load_dotenv()

from langchain_community.document_loaders import PyPDFDirectoryLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEndpointEmbeddings
from langchain_postgres import PGVector

DATABASE_URL = os.getenv("DATABASE_URL")
# PGVector needs the "+psycopg2" driver marker in the connection string
CONNECTION_STRING = DATABASE_URL.replace("postgresql://", "postgresql+psycopg2://")
COLLECTION_NAME = "policy_documents"

print("1. Waking up the Reader (PyPDF)...")
loader = PyPDFDirectoryLoader("./documents")
docs = loader.load()
print(f"-> Successfully read {len(docs)} pages from your documents.")

print("\n2. Chunking the text...")
text_splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=150)
chunks = text_splitter.split_documents(docs)
print(f"-> Successfully created {len(chunks)} text chunks.")

print("\n3. Waking up the Translator (Sentence-Transformers)...")
embeddings = HuggingFaceEndpointEmbeddings(
    model="sentence-transformers/all-MiniLM-L6-v2",
    huggingfacehub_api_token=os.getenv("HUGGINGFACE_API_TOKEN"),
)


print("\n4. Building the Filing Cabinet (Supabase / pgvector)...")
vectorstore = PGVector.from_documents(
    documents=chunks,
    embedding=embeddings,
    collection_name=COLLECTION_NAME,
    connection=CONNECTION_STRING,
    pre_delete_collection=True,  # wipes and rebuilds fresh each full run
)

print("\n-> SUCCESS! Vector database is ready in Supabase, with per-chunk source/page metadata for citations.")