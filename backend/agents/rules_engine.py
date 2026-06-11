# ---------- agents/rules_engine.py ----------
import pandas as pd
import re
from config import RULES_PATH


def load_rules():
    xls=pd.ExcelFile(RULES_PATH)
    rules={}
    for sheet in xls.sheet_names:
        df=xls.parse(sheet).fillna("")
        rules[sheet.lower()]=df.to_dict("records")
    return rules


def apply_rules(code, rules):
    findings = []
    seen = set()

    for rule in rules:
        pattern = rule.get("Pattern", "")
        if not pattern:
            continue

        try:
            matches = re.finditer(pattern, code, re.IGNORECASE)
            for m in matches:
                key = (rule.get("Rule Name"), m.start())
                if key in seen:
                    continue
                seen.add(key)

                findings.append({
                    "type": "ORG_RULE",
                    "rule": rule.get("Rule Name"),
                    "severity": rule.get("Severity"),
                    "category": rule.get("Category"),
                    "description": rule.get("Description"),
                    "recommendation": rule.get("Recommendation"),
                    "line": code[:m.start()].count("\n") + 1
                })
        except:
            pass

    return findings
