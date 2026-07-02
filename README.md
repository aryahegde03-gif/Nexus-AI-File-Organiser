# Nexus — AI Digital Housekeeper

A startup-style MVP for a desktop file organization experience.

## What this app includes

- Dashboard with `organized`, `files scanned`, `duplicates`, `untitled files`, and recoverable space.
- AI-style file categorization / renaming stubbed with heuristics.
- One-click organize + undo support.
- Semantic search powered by filename/content matching.
- Duplicate detection and cleanup recommendations.

## Run locally

1. Install frontend dependencies:
   ```bash
   npm install
   ```

2. Create an environment:
   ```bash
   python -m venv .venv
   ```

3. Activate the environment:
   ```bash
   .venv\Scripts\activate
   ```

4. Install dependencies and run:
   ```bash
   pip install fastapi uvicorn pydantic
   ```
   Run the backend manually from the workspace root:
   ```bash
   python -m uvicorn backend.main:app --reload --port 8000
   ```
   Press ctrl + shift + b or run:
   ```bash

   npm run dev
   ```

5. Set the scan path in the app to a folder you want to inspect.

