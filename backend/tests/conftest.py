import os, sys, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
os.environ["DATABASE_URL"] = f"sqlite:///{Path(tempfile.gettempdir()) / 'eie_test.db'}"   # never touches the real DB
import seed
seed.run(reset=True)
