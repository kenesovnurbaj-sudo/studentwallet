"""QA 10.1: a new database has exactly the tables, columns and keys of the ERD (docs/erd/erd.dot)."""
import re
from pathlib import Path

from sqlalchemy import create_engine, inspect

from app.database import Base
from app import models  # noqa: F401  registers the tables

ERD = Path(__file__).resolve().parents[2] / "docs" / "erd" / "erd.dot"


def read_erd() -> dict[str, dict[str, str]]:
    tables = {}
    for name, body in re.findall(r"^(\w+)\[label=<(.*?)>\];$", ERD.read_text(encoding="utf-8"), re.M):
        cells = re.findall(r'port="\w+">(?:<b>(\w+)</b>| )</td><td align="left">([^<]+)</td>', body)
        # the diagram shows one mark per column: PK, FK or UK; " ?" marks an optional column
        tables[name] = {col.removesuffix(" ?"): mark for mark, col in cells}
    return tables


def test_qa_10_1_erd_matches_database():
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    db = inspect(engine)
    erd = read_erd()
    assert set(erd) == set(db.get_table_names())
    for table, columns in erd.items():
        assert set(columns) == {c["name"] for c in db.get_columns(table)}, table
        assert {c for c, m in columns.items() if m == "PK"} == set(db.get_pk_constraint(table)["constrained_columns"])
        foreign = {c for fk in db.get_foreign_keys(table) for c in fk["constrained_columns"]}
        assert {c for c, m in columns.items() if m == "FK"} == foreign, table
