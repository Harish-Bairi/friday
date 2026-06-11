import os
import json
import pandas as pd
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.cluster import KMeans
from datetime import datetime
import requests

OLLAMA_URL = "http://localhost:11434/api/generate"
MODEL_NAME = "mistral"
MONITORS = {}
LIVE_DATA = {}
LAST_EMAIL_TIME = {}

def send_email(new_errors, total_errors):
    import smtplib
    from email.mime.text import MIMEText
    from datetime import datetime

    try:
        sender = "bhharish01@gmail.com"
        receiver = "harish19.bairi@outlook.com"
        password = "lmbi erwo buuq cxst"   # 🔐 your Gmail app password

        subject = "🚨 API Alert: Errors Detected"

        # ✅ HTML EMAIL (Styled)
        body = f"""
        <html>
        <body style="font-family:Arial; background:#f6f8fa; padding:20px;">

          <div style="max-width:500px; background:white; padding:20px; border-radius:10px; box-shadow:0 2px 10px rgba(0,0,0,0.1);">

            <h2 style="color:#dc2626; margin-bottom:10px;">🚨 API ERROR ALERT</h2>

            <p style="font-size:14px; color:#555;">
              New errors detected in your API monitoring system.
            </p>

            <div style="margin-top:20px;">

              <div style="padding:10px; border-left:5px solid #dc2626; margin-bottom:10px;">
                <strong>Errors Occurred (Live):</strong><br>
                <span style="font-size:20px; color:#dc2626;">{new_errors}</span>
              </div>

              <div style="padding:10px; border-left:5px solid #2563eb;">
                <strong>Baseline Errors:</strong><br>
                <span style="font-size:18px;">{total_errors}</span>
              </div>

            </div>

            <p style="margin-top:20px; font-size:13px; color:#777;">
              🕒 {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}
            </p>

            <div style="margin-top:20px; padding:10px; background:#fff7ed; border-radius:5px;">
              👉 Check dashboard for detailed analysis.
            </div>

          </div>

        </body>
        </html>
        """

        msg = MIMEText(body, "html")
        msg["Subject"] = subject
        msg["From"] = sender
        msg["To"] = receiver

        server = smtplib.SMTP("smtp.gmail.com", 587)
        server.starttls()
        server.login(sender, password)
        server.sendmail(sender, receiver, msg.as_string())
        server.quit()

        print("📧 Styled Gmail alert sent")

    except Exception as e:
        print("Email error:", e)

       
def detect_source(log):
    if "org_id" in log:
        return "salesforce"
    elif "model" in log:
        return "openai"
    return "system"

def parse_logs(folder):
    data = []

    for file in os.listdir(folder):
        with open(os.path.join(folder, file)) as f:
            for line in f:
                try:
                    log = json.loads(line)

                    data.append({
                        "latency": log.get("latency_ms", log.get("latency", 0)),
                        "status": log.get("status_code", log.get("status", 200)),
                        "cpu": log.get("cpu", 0),
                        "source": detect_source(log)
                    })
                except:
                    continue

    return pd.DataFrame(data)

def analyze(df):
    df["error"] = df["status"] >= 500
    df["latency_avg"] = df["latency"].rolling(3).mean()
    df["error_rate"] = df["error"].rolling(3).mean()

    results = []

    for _, row in df.iterrows():
        actions = []

        if row["latency"] > 1000:
            actions.append("⚠️ Latency Spike")

        if row["status"] >= 500:
            actions.append("❌ Failure Detected")

        if row["error_rate"] > 0.3:
            actions.append("📈 Error Rate Increasing")

        if row["cpu"] > 90:
            actions.append("🚀 Scale Recommended")

        if not actions:
            actions.append("✅ Healthy")

        results.append({
            "source": row["source"],
            "latency": int(row["latency"]),
            "status": int(row["status"]),
            "actions": actions
        })

    return results

def run_api_prediction(folder):
    df = parse_logs(folder)

    if df.empty:
        return {"error": "No valid logs found"}

    results = analyze(df)

    summary = {
        "total_logs": len(df),
        "avg_latency": int(df["latency"].mean()),
        "error_rate": round((df["status"] >= 500).mean() * 100, 2),
        "max_latency": int(df["latency"].max())
    }

    return {
        "summary": summary,
        "results": results
    }
def parse_advanced(file_path):
    logs = []

    with open(file_path, "r") as f:
        for line in f:
            try:
                log = json.loads(line)
                logs.append({
                    "timestamp": pd.to_datetime(log.get("timestamp")),
                    "latency": float(log.get("latency", log.get("latency_ms", 0))),
                    "status": int(log.get("status", log.get("status_code", 200))),
                    "error": log.get("error", "")
                })
            except:
                logs.append({
                    "timestamp": pd.to_datetime(datetime.now()),
                    "latency": np.random.randint(50, 1000),
                    "status": 500 if "error" in line.lower() else 200,
                    "error": line.strip()
                })

    return pd.DataFrame(logs)


def detect_anomalies(df):
    if len(df) < 10:
        df["anomaly"] = 1
        return df

    model = IsolationForest(contamination=0.05)
    df["anomaly"] = model.fit_predict(df[["latency"]])
    df["is_anomaly"] = df["anomaly"] == -1
    return df


def compute_metrics(df):
    df["minute"] = df["timestamp"].dt.floor("min")

    metrics = df.groupby("minute").agg({
        "latency": "mean",
        "status": lambda x: (x >= 500).sum()
    }).rename(columns={"status": "errors"})

    return metrics


def predict(metrics):
    metrics["trend"] = metrics["latency"].diff()
    metrics["predicted"] = metrics["latency"] + metrics["trend"]
    return metrics


def cluster_errors(df):
    errors = df[df["status"] >= 500]

    if len(errors) < 3:
        return []

    X = errors[["latency"]]
    kmeans = KMeans(n_clusters=2, n_init=10)
    errors["cluster"] = kmeans.fit_predict(X)

    return errors[["latency", "cluster"]].to_dict(orient="records")


def ollama_analysis(summary):
    prompt = f"Analyze API logs and explain issues:\\n{summary}"

    try:
        res = requests.post(OLLAMA_URL, json={
            "model": MODEL_NAME,
            "prompt": prompt,
            "stream": False
        })
        return res.json().get("response", "")
    except:
        return "LLM unavailable"


def run_advanced_analysis(file_path):
    import numpy as np
    import math
    from datetime import datetime
    import pandas as pd
    import json
    from sklearn.ensemble import IsolationForest
    from sklearn.cluster import KMeans
    import requests

    OLLAMA_URL = "http://localhost:11434/api/generate"
    MODEL_NAME = "mistral"

    # ---------- PARSE ----------
    logs = []

    with open(file_path, "r") as f:
        for line in f:
            try:
                log = json.loads(line)
                logs.append({
                    "timestamp": pd.to_datetime(log.get("timestamp")),
                    "latency": float(log.get("latency", log.get("latency_ms", 0))),
                    "status": int(log.get("status", log.get("status_code", 200))),
                    "error": log.get("error", "")
                })
            except:
                logs.append({
                    "timestamp": pd.to_datetime(datetime.now()),
                    "latency": np.random.randint(50, 1000),
                    "status": 500 if "error" in line.lower() else 200,
                    "error": line.strip()
                })

    df = pd.DataFrame(logs)

    if df.empty:
        return {"error": "No valid logs"}

    # ---------- ANOMALY ----------
    if len(df) > 10:
        model = IsolationForest(contamination=0.05)
        df["anomaly"] = model.fit_predict(df[["latency"]])
    else:
        df["anomaly"] = 1

    # ---------- METRICS ----------
    df["timestamp"] = pd.to_datetime(df["timestamp"], errors="coerce")
    df = df.dropna(subset=["timestamp"])
    df["minute"] = df["timestamp"].dt.floor("min")

    metrics = df.groupby("minute").agg({
        "latency": "mean",
        "status": lambda x: (x >= 500).sum()
    }).rename(columns={"status": "errors"})

    # ---------- PREDICTION ----------
    metrics["rolling"] = metrics["latency"].rolling(3).mean()
    metrics["trend"] = metrics["latency"].diff()
    metrics["predicted"] = metrics["latency"].ewm(span=5).mean()

    # ---------- CLEAN JSON (FIX YOUR ERROR) ----------
    def clean(v):
        if isinstance(v, float) and (math.isnan(v) or math.isinf(v)):
            return 0
        return v

    metrics = metrics.reset_index()

    for col in metrics.columns:
        metrics[col] = metrics[col].apply(clean)

    summary = {
        "avg_latency": clean(float(df["latency"].mean())),
        "max_latency": clean(float(df["latency"].max())),
        "total_errors": int((df["status"] >= 400).sum())
    }

    # ---------- CLUSTER ----------
    errors = df[df["status"] >= 500]
    clusters = []

    if len(errors) >= 3:
        X = errors[["latency"]]
        kmeans = KMeans(n_clusters=2, n_init=10)
        errors["cluster"] = kmeans.fit_predict(X)
        clusters = errors[["latency", "cluster"]].to_dict(orient="records")



    return {
        "summary": summary,
        "metrics": metrics.to_dict(orient="records"),
        "clusters": clusters
    }
# ==========================================================
# 🔥 ASYNC AI ANALYSIS (NEW FUNCTION)
# ==========================================================
def run_ai_only(result):
    import requests
    import json

    try:
        metrics = result["metrics"]

        # ✅ clean data
        sample = []
        for m in metrics[:20]:
            clean = {}
            for k, v in m.items():
                if hasattr(v, "strftime"):
                    clean[k] = v.strftime("%H:%M")
                elif isinstance(v, (int, float)):
                    clean[k] = float(v)
                else:
                    clean[k] = v.strftime("%H:%M") if hasattr(v, "strftime") else str(v)
            sample.append(clean)

        prompt = f"""
        API Summary:
        Avg Latency: {result['summary']['avg_latency']}
        Max Latency: {result['summary']['max_latency']}
        Base Errors: {result['summary']['total_errors']}
        New Errors (Live): {result['summary'].get('latest_errors', 0)}

        Focus on:
        - performance issues
        - anomaly patterns
        - recent error spikes

        Give 3 short insights only.
        """

        response = requests.post(
            "http://localhost:11434/api/generate",
            json={
                "model": "llama3",
                "prompt": prompt,
                "stream": False
            },
            timeout=300
        )

        return {"ai_insight": response.json()["response"]}

    except Exception as e:
        return {"ai_insight": f"LLM error: {str(e)}"}
        


def monitor_file(path, interval, job_id):
    import time

    if job_id in MONITORS:
        print("⚠️ Monitor already running for this job")
        return

    MONITORS[job_id] = True



    try:
        with open(path, "r") as f:
            f.seek(0, 2)  # 🔥 tail mode (only new logs)

            while MONITORS.get(job_id):
                line = f.readline()

                if not line:
                    time.sleep(interval)
                    continue

                result = process_new_lines([line])

                # ✅ APPEND metrics (not overwrite)
                LIVE_DATA[job_id]["metrics"].extend(
                    result.get("metrics", [])
                )

                # ✅ APPEND latencies
                new_latencies = result.get("summary", {}).get("latencies", [])
                LIVE_DATA[job_id]["summary"]["latencies"].extend(new_latencies)

                # ✅ UPDATE counters
                LIVE_DATA[job_id]["summary"]["total_requests"] += \
                    result.get("summary", {}).get("total_requests", 0)
                
                new_errors = result.get("summary", {}).get("total_errors", 0)

                # 🔥 ONLY update NEW ERRORS (cumulative)
                LIVE_DATA[job_id]["summary"]["latest_errors"] += new_errors
                
                # 🚨 SEND EMAIL ALERT (ONLY ON NEW ERRORS)

                if new_errors > 0:
                    import time
                    import threading

                    def stable_email():
                        try:
                            # 🔥 Step 1: capture initial value
                            time.sleep(3)
                            initial = LIVE_DATA[job_id]["summary"].get("latest_errors", 0)

                            # 🔥 Step 2: wait again and re-check
                            time.sleep(2)
                            final = LIVE_DATA[job_id]["summary"].get("latest_errors", 0)

                            base_errors = LIVE_DATA[job_id]["summary"].get("base_errors", 0)

                            # ✅ Step 3: send only if stable
                            if final == initial and final > 0:
                                print("📧 STABLE EMAIL → Live Errors:", final)
                                send_email(final, base_errors)
                            else:
                                print("⏳ Skipped email (still updating):", initial, "→", final)

                        except Exception as e:
                            print("Email thread error:", e)

                    now = time.time()
                    last = LAST_EMAIL_TIME.get(job_id, 0)

                    # 🔥 throttle emails (avoid spam)
                    if now - last > 10:
                        threading.Thread(target=stable_email).start()
                        LAST_EMAIL_TIME[job_id] = now

                #LIVE_DATA[job_id]["summary"]["total_errors"] += \
                    #result.get("summary", {}).get("total_errors", 0)
                


                # ✅ RECOMPUTE stats
                lat = LIVE_DATA[job_id]["summary"]["latencies"]

                if lat:
                    LIVE_DATA[job_id]["summary"]["avg_latency"] = sum(lat) / len(lat)
                    LIVE_DATA[job_id]["summary"]["max_latency"] = max(lat)

    except Exception as e:
        print("Monitor error:", e)

    finally:
        MONITORS.pop(job_id, None)

def stop_monitor(job_id):
    MONITORS.pop(job_id, None)
            
def process_new_lines(lines):
    import json

    metrics = []
    latencies = []
    errors = 0

    for line in lines:
        try:
            log = json.loads(line)

            latency = float(log.get("latency_ms", 0))
            status = int(log.get("status_code", 200))
            timestamp = log.get("timestamp")

            # ✅ build metric for chart
            metrics.append({
                "timestamp": timestamp,
                "latency": latency,
                "status": status
            })

            # ✅ collect latency
            latencies.append(latency)

            # ✅ error detection
            if status >= 400:
                errors += 1

        except Exception:
            continue

    return {
        "metrics": metrics,
        "summary": {
            "total_requests": len(metrics),
            "total_errors": errors,
            "latencies": latencies   # 🔥 CRITICAL FIX
        }
    }