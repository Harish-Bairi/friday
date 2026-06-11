# ---------- agents/orchestrator.py ----------

from .scanner import scan_folder
from .language_detector import detect_language
from .rules_engine import load_rules, apply_rules
from .ai_reviewer import ai_review


def calculate_score(issues):
    score = 100
    for i in issues:
        sev = i.get("severity", "LOW").upper()
        if sev == "HIGH":
            score -= 10
        elif sev == "MEDIUM":
            score -= 5
        else:
            score -= 2
    return max(score, 0)


def deduplicate_issues(issues):
    seen = set()
    unique = []

    for i in issues:
        key = (
            i.get("issue") or i.get("description"),
            i.get("line"),
            i.get("severity")
        )
        if key not in seen:
            seen.add(key)
            unique.append(i)

    return unique


def run_review(path):
    progress = []
    results = []
    total_files = 0
    total_issues = 0

    progress.append("🔍 Scanning files...")
    files = scan_folder(path)

    progress.append("📚 Loading rules...")
    rules_map = load_rules()

    progress.append("⚙️ Analyzing files...")

    for fp in files:
        try:
            with open(fp, encoding="utf-8", errors="ignore") as f:
                code = f.read()

            lang = detect_language(fp)
            if lang == "other":
                continue

            total_files += 1

            # Rule-based findings
            org_findings = apply_rules(code, rules_map.get(lang, []))

            # AI findings
            ai_findings = ai_review(code)
            #ai_findings = []

            # Merge
            all_issues = org_findings + ai_findings

            # Deduplicate
            all_issues = deduplicate_issues(all_issues)

            # Score
            score = calculate_score(all_issues)

            total_issues += len(all_issues)

            results.append({
                "file": fp,
                "language": lang,
                "summary": {
                    "total_issues": len(all_issues),
                    "score": score
                },
                "issues": all_issues
            })

        except Exception as e:
            results.append({
                "file": fp,
                "error": str(e)
            })

    progress.append("✅ Analysis complete")

    return {
        "progress": progress,
        "summary": {
            "total_files": total_files,
            "total_issues": total_issues,
            "average_score": int(
                sum(r.get("summary", {}).get("score", 100) for r in results if "summary" in r)
                / max(len([r for r in results if "summary" in r]), 1)
            )
        },
        "results": results
    }