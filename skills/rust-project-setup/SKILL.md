---
name: rust-project-setup
description: "Set up a new Rust project: cargo init, src/ tests/ docs/ docker/ folders, an empty gitignored .env, and a src/main.rs entrypoint with a figment + validator env-driven Settings struct. Supports an optional Vite + React + TypeScript frontend in frontend/. Use when bootstrapping a new Rust project."
---

# Rust project setup

Bootstrap a new Rust project from a clean directory. Do not overwrite existing files silently — if the target directory is not empty, inspect it first and ask before proceeding.

## Inputs

- Project target directory + project name (the package name; `cargo init` normalizes it to a valid crate name — lowercase, `-` → `_`).
- Frontend option: whether to scaffold React + TypeScript in `frontend/`. Ask if not specified.

## Steps

1. **Create the target directory** and verify no existing code is lost.

2. **Run `cargo init`** in the target directory. It creates `Cargo.toml` and a `src/main.rs` — work with what it produced and do not recreate files it owns.

3. **Create the folders** `tests/`, `docs/`, `docker/` (`src/` already exists) — plus `.gitkeep` in any that stay empty so they survive git.

4. **Create an empty `.env`** and make sure `.gitignore` contains `.env` (append it if missing; keep whatever cargo/git created — `/target`, `.env`, etc.). Never commit the `.env`.

5. **Add dependencies**: `cargo add figment validator serde --features serde/derive`. If `Env` is not available by default in the figment version resolved, add figment's `env` feature — check the crate docs rather than guessing.

6. **Create the entrypoint `src/main.rs`** with a figment + validator settings input that pulls config from the environment:

   ```rust
   use figment::{
       providers::{Env, Format},
       Figment,
   };
   use serde::Deserialize;
   use validator::Validate;

   #[derive(Debug, Deserialize, Validate)]
   struct Settings {
       name: String,
       #[validate(range(min = 1, max = 65535))]
       port: u16,
   }

   fn main() {
       // Env vars prefixed APP_ map to fields: APP_NAME -> name, APP_PORT -> port
       let settings: Settings = Figment::from(Env::prefixed("APP_"))
           .extract()
           .expect("failed to load settings from environment");
       settings.validate().expect("invalid settings");
       println!("Hello, {} on port {}", settings.name, settings.port);
   }
   ```

   - Required fields without a default are mandatory in the environment (`APP_NAME`, `APP_PORT`) — a missing one is the correct startup error, not a bug.
   - `#[validate(range(...))]` is the pattern for field validation — add or adjust rules for the project's real settings as it grows.
   - Keep the example minimal — replace `name`/`port` with the project's real settings as the project grows.
   - Adjust imports/features to the figment and validator versions actually resolved by `cargo add` — verify against their current docs before committing.

7. **Optional frontend** (only when the frontend option is requested) — scaffold a Vite + React + TypeScript app in `frontend/`:

   ```bash
   npm create vite@latest frontend -- --template react-ts
   ```

   Then `cd frontend && npm install`. Keep the frontend independent of the Rust side (separate `package.json`, no Rust build steps from it). Do not commit `node_modules/` — the Vite template's own `.gitignore` handles that.

8. **Verification** — run the entrypoint and confirm it starts:

   ```bash
   cargo run
   ```

   It should print the greeting without an error (with `APP_NAME`/`APP_PORT` set). If required env vars are missing, confirm the error names them — that is correct behavior — then re-run with the vars set to prove the happy path. If the frontend option was used, also run `cd frontend && npm run build` and report the result.

9. **Report** the resulting layout, the exact files created (including `.env` and `.gitignore`), the entrypoint command, and the frontend result if any.

## Layout (after setup)

```text
<name>/
  Cargo.toml
  src/main.rs
  src/
  tests/
  docs/
  docker/
  .env            # empty, gitignored
  .gitignore
  frontend/       # only when requested: Vite + React + TS
```
