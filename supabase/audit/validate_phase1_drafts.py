"""Offline structural checks only: never connects to or executes SQL on a database."""
from pathlib import Path
import re
import hashlib

base = Path(__file__).resolve().parents[1] / "migrations"
paths = sorted(base.glob("0*_phase1_*.sql"))
assert [int(p.name[:3]) for p in paths] == list(range(6, 20))
known = set("categories products product_variants product_images profiles customer_addresses customer_id_counter daily_order_counters".split())
created = set()
for p in paths:
    s = p.read_text()
    assert s.startswith("-- REVIEW ONLY.")
    assert s.count("BEGIN;") == s.count("COMMIT;") == 1
    assert s.rstrip().endswith("COMMIT;")
    assert not re.search(r"\b(?:DROP\s+(?:TABLE|SCHEMA|DATABASE)|TRUNCATE\s+(?:TABLE|public\.))", s, re.I)
    # Remove comments and SQL string contents; dollar-delimited function bodies
    # are still checked structurally (this is not a PostgreSQL grammar parser).
    cleaned = re.sub(r"'(?:''|[^'])*'", "''", s)
    cleaned = re.sub(r"--[^\n]*", "", cleaned)
    depth = 0
    for char in cleaned:
        if char == "(": depth += 1
        if char == ")": depth -= 1
        assert depth >= 0, p.name
    assert depth == 0 and s.count("$$") % 2 == 0, p.name
    for m in re.finditer(r"CREATE TABLE public\.(\w+)|REFERENCES public\.(\w+)", cleaned):
        new, ref = m.groups()
        if new:
            assert new not in known, new
            known.add(new)
            created.add(new)
            assert f"ALTER TABLE public.{new} ENABLE ROW LEVEL SECURITY;" in s
            assert f"REVOKE ALL ON TABLE public.{new} FROM PUBLIC, anon, authenticated, service_role;" in s
        else:
            assert ref in known, (p.name, ref)
    print(f"{p.name}: {hashlib.sha256(s.encode()).hexdigest()[:12]}")
backfill = paths[12].read_text()
rows = re.findall(r"\('([^']+)','([^']+)','([^']+)','([^']+)',(\d+),(true|false)\)",backfill)
assert len(rows) == len({r[2] for r in rows}) == len({r[3] for r in rows}) == 18
assert sum(int(r[4]) for r in rows) == 64
assert {(a,b,f) for a,b,_,_,_,f in rows} == {('ES-SAR-001','ES-SAR-0001','true'),('ES-KRT-002','ES-KRT-0002','false'),('ES-WST-003','ES-WST-0003','false')}
assert {a:sum(int(r[4]) for r in rows if r[0]==a) for a in {r[0] for r in rows}} == {'ES-SAR-001':10,'ES-KRT-002':37,'ES-WST-003':17}
for old,new,key,sku,qty,active in rows:
    assert key.startswith(old+'-') and sku == new+key[len(old):]
assert all(t in paths[-1].read_text() for t in created)
print(f"PASS: {len(paths)} draft files, {len(created)} new RLS-enabled tables, 18 unique variants, 64 units. No SQL executed.")
