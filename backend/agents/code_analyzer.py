import os
import re
import ast
from bs4 import BeautifulSoup

def analyze_codebase(path):
    edges = []

    for root, _, files in os.walk(path):
        for file in files:
            full = os.path.join(root, file)

            try:
                if file.endswith(".py"):
                    edges += analyze_python(full)

                elif file.endswith(".js"):
                    edges += analyze_js(full)

                elif file.endswith(".html"):
                    edges += analyze_html(full)

            except:
                pass

    return edges


def analyze_python(file):
    edges = []
    with open(file, "r", encoding="utf-8", errors="ignore") as f:
        tree = ast.parse(f.read())

    IGNORE = {"print", "len", "str", "int", "set", "max", "min"}

    for node in ast.walk(tree):
        if isinstance(node, ast.FunctionDef):
            for child in ast.walk(node):
                if isinstance(child, ast.Call):
                    if hasattr(child.func, "id"):
                        name = child.func.id
                        if name not in IGNORE:
                            edges.append((node.name, name))

    return edges


def analyze_js(file):
    edges = []
    with open(file, "r", encoding="utf-8", errors="ignore") as f:
        code = f.read()

    functions = re.findall(r'function\s+(\w+)', code)
    calls = re.findall(r'(\w+)\(', code)

    IGNORE = {
        "map","forEach","log","split","push","slice","join",
        "json","stringify","parse","length","toLowerCase",
        "toUpperCase","getElementById","addEventListener"
    }

    for f in functions:
        for c in calls:
            if f != c and c not in IGNORE:
                edges.append((f, c))

    # API calls
    apis = re.findall(r'fetch\(["\'](.*?)["\']', code)
    for api in apis:
        edges.append(("Frontend", api))

    return edges


def analyze_html(file):
    edges = []
    with open(file, "r", encoding="utf-8", errors="ignore") as f:
        soup = BeautifulSoup(f, "html.parser")

    for tag in soup.find_all():
        if tag.get("onclick"):
            edges.append((file, tag.get("onclick")))

    return edges