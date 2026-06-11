# ---------- main.py ----------
from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from agents.orchestrator import run_review
from agents.api_predictor import run_api_prediction
from agents.code_analyzer import analyze_codebase
from pydantic import BaseModel
from agents.api_predictor import LIVE_DATA
from fastapi import Query
from agents.core import build_index, search_code, explain

import shutil
import os
import requests
import pandas as pd
import threading
import uuid



app = FastAPI()

AI_JOBS = {}

class IndexRequest(BaseModel):
    path: str

class QueryRequest(BaseModel):
    query: str

class PathRequest(BaseModel):
    path: str
    interval: int = 0

OLLAMA_URL = "http://localhost:11434/api/generate"

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = "uploads"
API_UPLOAD_DIR = "api_uploads"

os.makedirs(UPLOAD_DIR, exist_ok=True)
os.makedirs(API_UPLOAD_DIR, exist_ok=True)

# Existing Code Review
@app.post("/scan")
def scan(req: dict):
    return run_review(req["path"])


# 🔥 NEW API PREDICTOR

@app.get("/api-live-data/{job_id}")
def get_live_data(job_id: str):
    from agents.api_predictor import LIVE_DATA

    return LIVE_DATA.get(job_id, {"summary": {}, "metrics": []})

@app.post("/api-stop/{job_id}")
def stop_api_monitor(job_id: str):
    from agents.api_predictor import stop_monitor
    stop_monitor(job_id)
    return {"status": "stopped"}
    
    
@app.post("/api-predict")
async def api_predict(files: list[UploadFile] = File(...)):
    folder = os.path.join(API_UPLOAD_DIR, "logs")
    os.makedirs(folder, exist_ok=True)

    for file in files:
        path = os.path.join(folder, file.filename)
        with open(path, "wb") as f:
            shutil.copyfileobj(file.file, f)

    return run_api_prediction(folder)
    
def generate_test_cases(code: str):
    prompt = f"""
You are a senior QA engineer.

Generate pytest test cases for the following Python code.

STRICT RULES:
- Output ONLY pytest code
- NO explanations
- NO markdown
- Generate multiple test functions

Python Code:
{code}
"""

    try:
        response = requests.post(
            "http://localhost:11434/api/generate",
            json={
                "model": "llama3:instruct",
                "prompt": prompt,
                "stream": False,
                "options": {
                    "num_predict": 400,
                    "temperature": 0.2
                }
            },
            timeout=300
        )

        # 🔥 DEBUG (keep this for now)
        print("RAW LLM RESPONSE:", response.text)

        # 🔥 SAFE JSON PARSE
        try:
            data = response.json()
        except Exception:
            return response.text

        # 🔥 HANDLE ALL FORMATS
        if isinstance(data, dict):
            if "response" in data:
                return data["response"]

            if "message" in data and "content" in data["message"]:
                return data["message"]["content"]

        return str(data)

    except Exception as e:
        print("LLM ERROR:", str(e))
        return f"ERROR: {str(e)}"


def scan_and_generate_tests(folder_path: str):
    results = []

    for root, _, files in os.walk(folder_path):
        for file in files:
            if file.endswith(".py"):
                path = os.path.join(root, file)

                try:
                    with open(path, "r", encoding="utf-8", errors="ignore") as f:
                        code = f.read()

                    #tests = generate_test_cases(code)
                    MAX_CHARS = 2500
                    trimmed_code = code[:MAX_CHARS]
                    tests = generate_test_cases(trimmed_code)

                    results.append({
                        "file": file,
                        "path": path,
                        "test_cases": tests
                    })

                except Exception as e:
                    results.append({
                        "file": file,
                        "error": str(e)
                    })

    return results


@app.post("/generate-tests")
def generate_tests(req: dict):
    return scan_and_generate_tests(req["path"])


@app.post("/export-tests/csv")
def export_tests_csv(data: list):
    df = pd.DataFrame(data)
    file_path = "test_cases.csv"
    df.to_csv(file_path, index=False)
    return FileResponse(file_path)


@app.post("/export-tests/excel")
def export_tests_excel(data: list):
    df = pd.DataFrame(data)
    file_path = "test_cases.xlsx"
    df.to_excel(file_path, index=False)
    return FileResponse(file_path)
    
@app.post("/api-analyze-advanced")
async def api_analyze_advanced(req: PathRequest):
    from agents.api_predictor import run_advanced_analysis, run_ai_only, monitor_file
    import threading, uuid, os

    path = req.path
    interval = req.interval

    if not os.path.exists(path):
        return {"error": "File not found"}

    # ✅ STEP 1: FIRST SCAN
    result = run_advanced_analysis(path)
    
    job_id = str(uuid.uuid4())
    # 🔥 SEED INITIAL DATA (CRITICAL FIX)
    
    LIVE_DATA[job_id] = {
        "metrics": result["metrics"],
        "summary": {
            "avg_latency": result["summary"]["avg_latency"],
            "max_latency": result["summary"]["max_latency"],

            # 🔥 FIXED: store initial errors separately
            "base_errors": result["summary"]["total_errors"],

            # 🔥 DO NOT TOUCH AFTER THIS
            "total_errors": result["summary"]["total_errors"],

            # 🔥 cumulative new errors
            "latest_errors": 0,

            "latencies": [m.get("latency", 0) for m in result["metrics"]],
            "total_requests": len(result["metrics"])
        }
    }

    AI_JOBS[job_id] = {
        "status": "running",
        "result": None
    }

    # ✅ STEP 2: AI BACKGROUND
    def run_ai():
        result["summary"]["latest_errors"] = 0
        ai_result = run_ai_only(result)
        AI_JOBS[job_id] = {
            "status": "done",
            "result": ai_result
        }

    threading.Thread(target=run_ai).start()

    # ✅ STEP 3: START MONITORING (NEW)
    if interval > 0:
        threading.Thread(
            target=monitor_file,
            args=(path, interval, job_id),
            daemon=True
        ).start()

    return {
        "job_id": job_id,
        "summary": result["summary"],
        "metrics": result["metrics"]
    }
    
@app.get("/api-ai-status/{job_id}")
def get_ai_status(job_id: str):
    job = AI_JOBS.get(job_id)

    if not job:
        return {"status": "not_found"}

    return job

@app.post("/code-flow")
def code_flow(req: dict):

    edges = analyze_codebase(req["path"])

    # ✅ limit edges (keep your logic)
    MAX_EDGES = 120
    edges = edges[:MAX_EDGES]

    # ✅ NEW: convert to Cytoscape format
    nodes = set()
    cy_edges = []

    for src, dst in edges:
        nodes.add(src)
        nodes.add(dst)

        cy_edges.append({
            "data": {
                "source": src,
                "target": dst
            }
        })

    cy_nodes = [{"data": {"id": n}} for n in nodes]

    return {
        "nodes": cy_nodes,
        "edges": cy_edges
    }

@app.get("/api-refresh-insights/{job_id}")
def refresh_insights(job_id: str):
    from agents.api_predictor import run_ai_only, LIVE_DATA

    data = LIVE_DATA.get(job_id)

    if not data:
        return {"error": "Job not found"}

    # 🔥 Build fresh result object
    result = {
        "summary": {
            "avg_latency": data["summary"]["avg_latency"],
            "max_latency": data["summary"]["max_latency"],
            "total_errors": data["summary"]["total_errors"],
            "latest_errors": data["summary"].get("latest_errors", 0)
        },
        "metrics": data.get("metrics", [])
    }

    ai = run_ai_only(result)

    return ai
    
@app.get("/get-code")
def get_code(query: str, path: str):
    import os

    if not os.path.exists(path):
        return {"error": f"Invalid path: {path}"}

    for root, _, files in os.walk(path):
        for file in files:
            if file.endswith(".py"):
                file_path = os.path.join(root, file)

                try:
                    with open(file_path, "r", encoding="utf-8") as f:
                        lines = f.readlines()

                        for i, line in enumerate(lines):
                            if query in line:
                                snippet = "".join(lines[max(0, i-5): i+15])
                                return {
                                    "code": f"{file_path}\n\n{snippet}"
                                }

                except:
                    continue

    return {"error": f"{query} not found"}
    
# 🔥 AI EXPLAIN FUNCTION (NEW)
@app.post("/explain")
def explain_code(data: dict):
    code = data.get("code", "")
    func_name = data.get("function", "")

    prompt = f"""
You are a senior software engineer.

Explain this function in simple terms.

Function Name: {func_name}

Code:
{code}

Explain in 2-3 lines:
- What it does
- What external functions it calls
- What problem it solves
"""

    try:
        response = requests.post(
            OLLAMA_URL,
            json={
                "model": "mistral",   # or llama3
                "prompt": prompt,
                "stream": False
            },
            timeout=120
        )

        result = response.json()

        return {
            "explanation": result.get("response", "No explanation")
        }

    except Exception as e:
        return {
            "explanation": f"❌ Error: {str(e)}"
        }

@app.post("/semantic-index")
def semantic_index(req: IndexRequest):
    count = build_index(req.path)
    return {"chunks": count}


@app.post("/semantic-search")
def semantic_search(req: QueryRequest):
    results = search_code(req.query)
    explanation = explain(req.query, results)

    return {
        "results": results,
        "explanation": explanation
    }