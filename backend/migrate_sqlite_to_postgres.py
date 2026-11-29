"""Non-destructive migration script: copies all existing SQLite data into PostgreSQL.

Usage (from backend/ folder):
    python migrate_sqlite_to_postgres.py --dry-run
    python migrate_sqlite_to_postgres.py --target "postgresql+psycopg2://postgres:PASS@localhost:5432/campora_db"
"""
import argparse
import os
from pathlib import Path
from sqlalchemy import create_engine, inspect, MetaData, text
from app.database import Base, _normalize_db_url
import app.models  # noqa: F401


DEFAULT_SQLITE = Path(__file__).resolve().parent / "data" / "app.db"


def migrate(sqlite_path: Path, target_url: str, dry_run: bool = False):
    if not sqlite_path.exists():
        raise FileNotFoundError(f"SQLite file not found: {sqlite_path}")

    src_engine = create_engine(f"sqlite:///{sqlite_path}")
    src_meta = MetaData()
    src_meta.reflect(bind=src_engine)

    # Order tables so parent tables are inserted before child tables (respects foreign keys)
    ordered_tables = [t for t in Base.metadata.sorted_tables if t.name in src_meta.tables]

    print(f"Source SQLite: {sqlite_path} ({len(ordered_tables)} tables)")
    if dry_run:
        with src_engine.connect() as src_conn:
            for tbl in ordered_tables:
                cnt = src_conn.execute(text(f'SELECT COUNT(*) FROM "{tbl.name}"')).scalar()
                print(f"  [DRY-RUN] {tbl.name}: {cnt} rows ready to migrate")
        print("\nDry run complete. No target database was modified.")
        return

    norm_target = _normalize_db_url(target_url)
    if norm_target.startswith("sqlite"):
        raise ValueError("Target URL must be a PostgreSQL connection string, not SQLite.")

    dst_engine = create_engine(norm_target, pool_pre_ping=True)
    # Ensure all tables exist in target PostgreSQL (safe if Alembic already created them)
    Base.metadata.create_all(dst_engine)

    dst_inspector = inspect(dst_engine)
    with src_engine.connect() as src_conn, dst_engine.begin() as dst_conn:
        for tbl in ordered_tables:
            src_tbl = src_meta.tables[tbl.name]
            rows = src_conn.execute(src_tbl.select()).mappings().all()
            if not rows:
                print(f"  {tbl.name}: 0 rows (skipped)")
                continue

            existing = dst_conn.execute(text(f'SELECT COUNT(*) FROM "{tbl.name}"')).scalar()
            if existing and existing > 0:
                print(f"  {tbl.name}: already has {existing} rows in PostgreSQL (skipped to avoid duplicates)")
                continue

            # Insert in batches
            payload = [dict(r) for r in rows]
            dst_conn.execute(tbl.insert(), payload)
            print(f"  {tbl.name}: migrated {len(payload)} rows")

            # Reset PostgreSQL SERIAL sequence if the table has an integer primary key named 'id'
            pk_cols = [c.name for c in tbl.primary_key.columns]
            if pk_cols == ["id"] and "id" in [c["name"] for c in dst_inspector.get_columns(tbl.name)]:
                dst_conn.execute(
                    text(
                        f"SELECT setval(pg_get_serial_sequence('\"{tbl.name}\"', 'id'), "
                        f"COALESCE((SELECT MAX(id) FROM \"{tbl.name}\"), 1), true)"
                    )
                )

    print("\nMigration completed successfully. Your original SQLite file was NOT modified or deleted.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Migrate CAMPORA SQLite data to PostgreSQL safely.")
    parser.add_argument("--sqlite", type=Path, default=DEFAULT_SQLITE, help="Path to source SQLite app.db")
    parser.add_argument("--target", type=str, default=os.getenv("DATABASE_URL", ""), help="Target PostgreSQL URL")
    parser.add_argument("--dry-run", action="store_true", help="Inspect SQLite rows without connecting to PostgreSQL")
    args = parser.parse_args()

    if not args.dry_run and not args.target:
        raise SystemExit("Error: provide --target postgresql+psycopg2://... or set DATABASE_URL in backend/.env")

    migrate(args.sqlite, args.target, dry_run=args.dry_run)
