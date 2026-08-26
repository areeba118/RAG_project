from langchain_community.vectorstores import Chroma
from langchain_community.embeddings import HuggingFaceEmbeddings
from langchain_ollama import ChatOllama
from langchain_openai import ChatOpenAI
from langchain_classic.chains import RetrievalQA
import os
import sys
from dotenv import load_dotenv

load_dotenv()

# 1. Initialize local embeddings and load the persistent vector database
print("Initializing local database components...")
embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
vectorstore = Chroma(persist_directory="./chroma_db", embedding_function=embeddings)

def get_qa_chain(engine="local"):
    """Constructs and returns the RetrievalQA chain based on the selected engine ('local' or 'cloud')."""
    if engine == "cloud":
        print("Using Cloud Engine (OpenRouter)")
        llm = ChatOpenAI(
            base_url="https://openrouter.ai/api/v1",
            openai_api_key=os.getenv("OPENROUTER_API_KEY"),
            model_name="meta-llama/llama-3-8b-instruct",
            temperature=0.1
        )
    else:
        print("Using Local Engine (Ollama)")
        llm = ChatOllama(model="llama3", temperature=0.1)

    # Construct the RetrievalQA pipeline linking the database to the LLM
    qa_chain = RetrievalQA.from_chain_type(
        llm=llm,
        chain_type="stuff",
        retriever=vectorstore.as_retriever(search_kwargs={"k": 2})  # Retrieves top 2 matching segments
    )
    return qa_chain

# Allow standalone script execution (e.g., running `python chat.py` directly in terminal)
if __name__ == "__main__":
    qa_chain = get_qa_chain("local")
    
    print("\n==================================================")
    print("  Local RAG Policy Chatbot Initialized Successfully")
    print("  Type 'exit' or 'quit' to terminate the session.")
    print("==================================================\n")

    while True:
        try:
            query = input("Ask a question about company policy: ").strip()
            if not query:
                continue
            if query.lower() in ['exit', 'quit']:
                print("Terminating chatbot session. Goodbye.")
                sys.exit(0)
                
            print("\nSearching database and generating response...")
            response = qa_chain.invoke(query)
            
            print("\n--- AI Chatbot Answer ---")
            print(response["result"])
            print("-" * 25 + "\n")
            
        except KeyboardInterrupt:
            print("\nSession interrupted. Exiting.")
            sys.exit(0)