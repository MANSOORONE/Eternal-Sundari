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

# The exact reviewed SKU/quantity rows, independent of the aggregate assertions.
expected_quantities = {
    'ES-SAR-001-RED-FS': 6, 'ES-SAR-001-GRN-FS': 4,
    **{'ES-KRT-002-ROSE-' + size: qty for size, qty in zip(('XS','S','M','L','XL'),(2,5,7,4,2))},
    **{'ES-KRT-002-IVR-' + size: qty for size, qty in zip(('XS','S','M','L','XL'),(3,4,6,3,1))},
    **{'ES-WST-003-BLK-' + size: qty for size, qty in zip(('S','M','L'),(3,5,2))},
    **{'ES-WST-003-GLD-' + size: qty for size, qty in zip(('S','M','L'),(2,4,1))}
}
assert {r[2]: int(r[4]) for r in rows} == expected_quantities
security = paths[11].read_text()
assert "GRANT SELECT ON TABLE public.profiles TO service_role;" in security
assert not re.search(r"GRANT[^;]*\bINSERT\b[^;]*ON TABLE public\.profiles TO service_role", security, re.I)
assert "GRANT SELECT, INSERT, UPDATE ON TABLE public.customer_id_counter" not in security
assert "c.id=products.category_id" in security and "p.id=product_images.product_id" in security
assert "GRANT SELECT ON public.product_images TO anon, authenticated" not in security
assert "has_any_column_privilege" in paths[13].read_text()
assert "Migration 004 profile protection regression" in paths[13].read_text()
assert "return_deadline_exclusive" in paths[6].read_text()
assert "request_time < item.delivered_at" in paths[6].read_text()
assert "phase1_cancellation_quantity" in paths[6].read_text()
assert "phase1_payment_refund_guard" in paths[4].read_text()
assert "phase1_reservation_identity" in paths[3].read_text()
assert "phase1_reset_contact_verification" in paths[2].read_text()
assert "New variant must start with zero legacy stock" in backfill
assert "phase1_product_sku_readonly" in backfill
index_names = re.findall(r"CREATE INDEX (p1_fk_\w+) ON", security)
assert len(index_names) == len(set(index_names)) == 61
assert all(len(n.encode()) <= 63 for n in index_names)
print("PASS: exact per-variant opening quantities, targeted draft regression checks, 61 distinct additional FK indexes.")

# Optional purely local parser; this never opens a database connection.
try:
    from pglast import parse_sql
except ImportError:
    print("SKIP: PostgreSQL grammar parser (pglast) is not installed. No runtime or grammar-validation claim.")
else:
    for p in paths:
        parse_sql(p.read_text())
    print("PASS: local PostgreSQL statement parsing (not semantic or PL/pgSQL runtime validation).")
