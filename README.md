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

2. Install backend Python dependencies:
   ```bash
   python -m pip install -r requirements.txt
   ```

3. Start the backend:
   ```bash
   npm run backend
   ```

4. Start the frontend in another terminal:
   ```bash
   npm run dev
   ```

5. Set the scan path in the app to a folder you want to inspect.

## Notes

- The backend defaults to the `scan_target` folder in the repository when available.
- The current implementation is a working MVP shell. It uses heuristic AI naming and categorization logic.
- This is designed for future upgrade into a Tauri desktop app with a local Python AI service.
