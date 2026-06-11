import subprocess
import webbrowser
import time
import os

print("🚀 Starting Agentic AI Platform...")

# Start Backend
backend_path = os.path.join(os.getcwd(), "backend")
backend = subprocess.Popen(
    ["python", "-m", "uvicorn", "main:app", "--reload"],
    cwd=backend_path
)

print("⏳ Waiting for backend...")
time.sleep(3)

# Start Frontend
frontend_path = os.path.join(os.getcwd(), "frontend")
frontend = subprocess.Popen(
    ["python", "-m", "http.server", "3000"],
    cwd=frontend_path
)

print("🌐 Opening browser...")
time.sleep(2)
webbrowser.open("http://localhost:3000")

print("✅ App Started")

try:
    backend.wait()
    frontend.wait()
except KeyboardInterrupt:
    print("🛑 Stopping...")
    backend.terminate()
    frontend.terminate()