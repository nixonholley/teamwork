---
name: python-project-setup
description: "Set up a new Python project: uv init, src/ tests/ docs/ docker/ folders, an empty gitignored .env, and a main.py entrypoint with a pydantic-settings env-driven Settings class. Supports an optional Vite + React + TypeScript frontend in frontend/. Use when bootstrapping a new Python project."
---

# Python project setup

Bootstrap a new Python project from a clean directory. Do not overwrite existing files silently — if the target directory is not empty, inspect it first and ask before proceeding.

## Inputs

- Project target directory + project name (derive the importable package name from the project name: lowercase, `-` → `_`).
- Frontend option: whether to scaffold React + TypeScript in `frontend/`. Ask if not specified.

## Steps

1. **Create the target directory** and verify no existing code is lost.

2. **Run `uv init`** in the target directory. Inspect what it produced (flat `main.py` vs. src-layout package) and work with it — do not recreate files it owns. If a src layout is wanted, make sure the package is importable under `src/` (e.g. an `src/<name>/__init__.py`) and that `pyproject.toml` points the build at it.

3. **Create the folders** `src/`, `tests/`, `docs/`, `docker/` — plus `.gitkeep` in any that stay empty so they survive git.

4. **Create an empty `.env`** and make sure `.gitignore` contains `.env` (append it if missing; also keep whatever uv/git created — `.venv/`, `__pycache__/`, etc.). Never commit the `.env`.

5. **Create the entrypoint `main.py`** at the repo root with a pydantic-settings input that pulls config from the environment (the catalog-style pattern):

   ```python
   from pydantic import Field
   from pydantic_settings import BaseSettings

   class Settings(BaseSettings, cli_parse_args=True):
       name: str = "world"
       port: int = Field(default=8000, ge=1, le=65535)

   def main() -> None:
       settings = Settings()
       print(f"Hello, {settings.name} on port {settings.port}")

   if __name__ == "__main__":
       main()
   ```

   - Add `pydantic` and `pydantic-settings` to the project: `uv add pydantic pydantic-settings`.
   - `cli_parse_args=True` makes CLI flags win over environment variables; omit it if pure env is wanted. Fields with `= default` are optional; anything without a default is required.
   - Keep the example minimal — replace `name`/`port` with the project's real settings as the project grows.

6. **Optional frontend** (only when the frontend option is requested) — scaffold a Vite + React + TypeScript app in `frontend/`:

   ```bash
   npm create vite@latest frontend -- --template react-ts
   ```

   Then `cd frontend && npm install`. Keep the frontend independent of the Python side (separate `package.json`, no Python imports from it). Do not install dependencies or commit `node_modules/` — the Vite template's own `.gitignore` handles that.

7. **Verification** — run the entrypoint and confirm it starts (do not need a full test suite):

   ```bash
   uv run main.py
   ```

   It should print the greeting without an error. If the frontend option was used, also run `cd frontend && npm run build` and report the result. If the entrypoint needs required env vars, confirm the error message names them (that is correct behavior) and re-run with the vars set to prove the happy path.

8. **Report** the resulting layout, the exact files created (including `.env` and `.gitignore`), the entrypoint command, and the frontend result if any.

## Layout (after setup)

```text
<name>/
  pyproject.toml
  main.py
  src/
  tests/
  docs/
  docker/
  .env            # empty, gitignored
  .gitignore
  frontend/       # only when requested: Vite + React + TS
```
