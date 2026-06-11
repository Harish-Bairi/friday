import os

BASE_DIR = os.path.dirname(os.path.dirname(__file__))
RULES_PATH = os.path.join(BASE_DIR, "rules", "code_review_rules.xlsx")
MAX_FILE_SIZE = 500_000
SUPPORTED_LANGUAGES = [
    "python","java","csharp","sql",
    "javascript","json","yaml","xml","html"
]