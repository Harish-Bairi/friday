import os
import faiss
import numpy as np
import pickle
import requests
from sentence_transformers import SentenceTransformer

# =========================
# CONFIG
# =========================
INDEX_PATH = "backend/vector_store/index.faiss"
META_PATH = "backend/vector_store/metadata.pkl"

SUPPORTED_EXT = (".py", ".js", ".ts", ".java", ".cpp")

CHUNK_SIZE = 40
CHUNK_OVERLAP = 10
TOP_K = 5

OLLAMA_URL = "http://localhost:11434/api/generate"
OLLAMA_MODEL = "deepseek-coder"

# =========================
# LOAD EMBEDDING MODEL
# =========================
model = SentenceTransformer("all-MiniLM-L6-v2")

# =========================
# FILE LOADER
# =========================
def load_files(folder_path):
    files_data = []

    for root, _, files in os.walk(folder_path):
        for file in files:
            if file.endswith(SUPPORTED_EXT):
                full_path = os.path.join(root, file)

                try:
                    with open(full_path, "r", encoding="utf-8", errors="ignore") as f:
                        content = f.read()

                    files_data.append({
                        "path": full_path,
                        "content": content
                    })

                except Exception:
                    continue

    return files_data

# =========================
# CHUNKING
# =========================
def chunk_text(text):
    lines = text.split("\n")
    chunks = []

    for i in range(0, len(lines), CHUNK_SIZE - CHUNK_OVERLAP):
        chunk = "\n".join(lines[i:i + CHUNK_SIZE])

        if chunk.strip():
            chunks.append(chunk)

    return chunks

# =========================
# EMBEDDINGS
# =========================
def embed_texts(texts):
    return model.encode(texts, show_progress_bar=False)

# =========================
# BUILD INDEX
# =========================
def build_index(folder_path):
    files = load_files(folder_path)

    all_chunks = []
    metadata = []

    for file in files:
        chunks = chunk_text(file["content"])

        for chunk in chunks:
            all_chunks.append(chunk)
            metadata.append({
                "file": file["path"],
                "code": chunk
            })

    if not all_chunks:
        return 0

    embeddings = embed_texts(all_chunks)

    dim = embeddings.shape[1]
    index = faiss.IndexFlatL2(dim)

    index.add(np.array(embeddings).astype("float32"))

    os.makedirs("backend/vector_store", exist_ok=True)

    faiss.write_index(index, INDEX_PATH)

    with open(META_PATH, "wb") as f:
        pickle.dump(metadata, f)

    return len(all_chunks)

# =========================
# SEARCH
# =========================
def search_code(query):
    if not os.path.exists(INDEX_PATH):
        return []

    index = faiss.read_index(INDEX_PATH)

    with open(META_PATH, "rb") as f:
        metadata = pickle.load(f)

    query_vec = embed_texts([query])

    distances, indices = index.search(
        np.array(query_vec).astype("float32"),
        TOP_K
    )

    results = []

    for idx in indices[0]:
        if idx < len(metadata):
            results.append(metadata[idx])

    return results

# =========================
# AI EXPLANATION (OPTIONAL)
# =========================
def explain(query, results):
    if not results:
        return "No relevant code found."

    context = "\n\n".join([r["code"] for r in results])

    prompt = f"""
You are a code assistant.

Answer the question based on the provided code.

Question:
{query}

Code:
{context}
"""

    try:
        res = requests.post(
            OLLAMA_URL,
            json={
                "model": OLLAMA_MODEL,
                "prompt": prompt,
                "stream": False
            }
        )

        return res.json().get("response", "")

    except Exception:
        return "Explanation service unavailable."