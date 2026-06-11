# ---------- agents/scanner.py ----------
import os
from config import MAX_FILE_SIZE

def scan_folder(path):
    files=[]
    for root,_,names in os.walk(path):
        for f in names:
            fp=os.path.join(root,f)
            try:
                if os.path.getsize(fp)>MAX_FILE_SIZE:
                    continue
                files.append(fp)
            except:
                continue
    return files