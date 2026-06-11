# ---------- agents/language_detector.py ----------
import os
EXT_MAP={
 ".py":"python",".java":"java",".cs":"csharp",".sql":"sql",
 ".js":"javascript",".json":"json",".yaml":"yaml",".yml":"yaml",
 ".xml":"xml",".html":"html"
}

def detect_language(fp):
    return EXT_MAP.get(os.path.splitext(fp)[1].lower(),"other")