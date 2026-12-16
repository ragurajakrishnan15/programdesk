import os
import tempfile

# Use DATABASE_URL if set (CI runs against Postgres); otherwise a throwaway SQLite file.
# Must run before anything imports app.db.
_tmp = tempfile.mkdtemp()
os.environ.setdefault("DATABASE_URL", f"sqlite:///{os.path.join(_tmp, 'test.db')}")
