# Python profile
- Test: `pytest -q --tb=short -x`; single test: `pytest path::test_name -q`
- Lint: `ruff check --output-format concise`
- Install: `pip install -q -r requirements.txt` / `uv sync -q`
- Never read: `.venv/`, `__pycache__/`, `*.egg-info/`, `poetry.lock`, `uv.lock`, large `.ipynb` (grep the cell instead)
- Data files (csv/parquet): inspect with `head -5` or a 3-line pandas `.head()/.info()` script, never Read.
