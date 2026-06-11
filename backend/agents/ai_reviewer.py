# ---------- agents/ai_reviewer.py ----------
import subprocess
import requests
import json
import re

OLLAMA_MODELS = ["codellama", "mistral", "phi3"]
HF_API_URL = "https://api-inference.huggingface.co/models/microsoft/phi-2"

def clean_text(text):
    if not text:
        return ""
    # ✅ Strip ANSI/terminal escape sequences
    text = re.sub(r'\x1b\[[0-9;]*[a-zA-Z]', '', text)
    text = re.sub(r'\x1b\[[0-9;]*m', '', text)
    # ✅ Strip non-printable control chars
    text = re.sub(r'[\x00-\x1f\x7f]', ' ', text)
    # ✅ Strip unicode escape artifacts like Ξ[8D Ξ[K
    text = re.sub(r'[\u2260-\u2265]\[[^\s]*', '', text)
    text = re.sub(r'\[[0-9]*[A-Za-z]', '', text)
    # ✅ Collapse multiple spaces
    text = re.sub(r' {2,}', ' ', text).strip()
    return text
    
def run_ollama(model, prompt):
    try:
        res = subprocess.run(
            ["ollama", "run", model, prompt],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="ignore",
            timeout=600
        )
        if res.returncode == 0 and res.stdout.strip():
            return res.stdout.strip()
    except Exception:
        pass
    return None


def run_huggingface(prompt):
    try:
        response = requests.post(
            HF_API_URL,
            headers={"Content-Type": "application/json"},
            json={"inputs": prompt},
            timeout=300
        )
        if response.status_code == 200:
            data = response.json()
            if isinstance(data, list) and "generated_text" in data[0]:
                return data[0]["generated_text"]
    except Exception:
        pass
    return None


def build_prompt2(code):
    return f"""
You are a senior code reviewer.

Review the following code and return JSON array:
[
  {{
    "issue": "...",
    "severity": "LOW|MEDIUM|HIGH",
    "fix": "..."
  }}
]

Code:
{code}
"""

def build_prompt(code):
    return f"""Review this code for issues.
For each issue found, respond in EXACTLY this format, one per line:
ISSUE: <issue description> | SEVERITY: <HIGH or MEDIUM or LOW or CRITICAL> | FIX: <fix description>

Code:
{code}"""

def parse_ai_output(result):
    if not result:
        return [{"issue": "AI review unavailable", "severity": "LOW", "fix": "Check AI service"}]
    
    items = []
    raw = clean_text(str(result))
    lines = raw.splitlines()
    
    for line in lines:
        line = line.strip()
        if "ISSUE:" in line.upper() and "FIX:" in line.upper():
            try:
                issue_part = re.search(r'ISSUE:\s*(.+?)\s*\|', line, re.IGNORECASE)
                fix_part   = re.search(r'FIX:\s*(.+)', line, re.IGNORECASE)
                # ✅ Extract severity if present, else default to MEDIUM
                sev_part   = re.search(r'SEVERITY:\s*(HIGH|MEDIUM|LOW|CRITICAL)', line, re.IGNORECASE)
                
                if issue_part and fix_part:
                    items.append({
                        "issue":    issue_part.group(1).strip(),
                        "severity": sev_part.group(1).upper().strip() if sev_part else "MEDIUM",
                        "fix":      fix_part.group(1).strip()
                    })
            except:
                continue
    
    return items if items else [{
        "issue": "AI Review",
        "severity": "MEDIUM",
        "fix": raw
    }]


def parse_ai_output3(output):
    output = clean_text(output)

    try:
        # extract all JSON arrays
        matches = re.findall(r'\[\s*{.*?}\s*\]', output, re.DOTALL)

        for m in matches:
            try:
                return json.loads(m)
            except:
                continue
    except Exception:
        pass

    return [{
        "issue": output.strip(),
        "severity": "MEDIUM",
        "fix": "Manual review needed"
    }]





def parse_ai_output_Original(output):
    try:
        # Try JSON extraction
        start = output.find("[")
        end = output.rfind("]") + 1
        if start != -1 and end != -1:
            return json.loads(output[start:end])
    except:
        pass

    # fallback
    return [{
        "issue": output[:300],
        "severity": "MEDIUM",
        "fix": "Manual review needed"
    }]


    
def ai_review2(code):
    prompt = build_prompt(code)

    # Try local models first (FREE)
    for model in OLLAMA_MODELS:
        result = run_ollama(model, prompt)
        if result:
            parsed = parse_ai_output(result)           
            return [{
                "type": "AI_REVIEW",
                "model": model,
                "issue": item.get("issue", "Unknown"),
                "severity": item.get("severity", "MEDIUM").upper(),
                "fix": item.get("fix", "")
            } for item in parsed]

    # Fallback → HuggingFace (FREE)
    result = run_huggingface(prompt)
    if result:
        parsed = parse_ai_output(result)
        return [{
            "type": "AI_REVIEW",
            "model": "hf-phi2",
            **item
        } for item in parsed]

    return [{
        "type": "AI_REVIEW",
        "issue": "AI review unavailable",
        "severity": "LOW",
        "fix": "Check AI service"
    }]
 

def ai_review(code):
    prompt = build_prompt(code)

    for model in OLLAMA_MODELS:
        result = run_ollama(model, prompt)
        if result:
            parsed = parse_ai_output(result)
            return [{
                "type": "AI_REVIEW",
                "model": model,
                "issue": item.get("issue"),
                "severity": item.get("severity", "MEDIUM"),
                "fix": item.get("fix", "Manual review needed")
            } for item in parsed]

    result = run_huggingface(prompt)
    if result:
        parsed = parse_ai_output(result)
        return [{
            "type": "AI_REVIEW",
            "model": "hf-phi2",
            "issue": item.get("issue"),
            "severity": item.get("severity", "MEDIUM"),
            "fix": item.get("fix", "Manual review needed")
        } for item in parsed]

    return [{"type": "AI_REVIEW", "issue": "AI review unavailable", "severity": "LOW", "fix": "Check AI service"}]