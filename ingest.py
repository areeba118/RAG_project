from langchain_community.document_loaders import PyPDFDirectoryLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_community.vectorstores import Chroma

print("1. Waking up the Reader (PyPDF)...")
loader = PyPDFDirectoryLoader("./documents")
docs = loader.load()
print(f"-> Successfully read {len(docs)} pages from your documents.")

print("\n2. Chunking the text...")
text_splitter = RecursiveCharacterTextSplitter(chunk_size=1000, chunk_overlap=150)
chunks = text_splitter.split_documents(docs)
print(f"-> Successfully created {len(chunks)} text chunks.")

# Each chunk keeps loader-provided metadata: {"source": "<pdf path>", "page": <0-indexed int>}.
# api.py's /chat endpoint reads this metadata straight off retrieved chunks to build
# source citations ("policy.pdf, page 4") shown under each answer in the UI.

print("\n3. Waking up the Translator (Sentence-Transformers)...")
embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")

print("\n4. Building the Filing Cabinet (ChromaDB)...")
vectorstore = Chroma.from_documents(
    documents=chunks,
    embedding=embeddings,
    persist_directory="./chroma_db"
)

print("\n-> SUCCESS! Vector database is ready, with per-chunk source/page metadata for citations.")