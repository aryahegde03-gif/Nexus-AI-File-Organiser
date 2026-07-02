# Nexus — AI Digital Housekeeper

> Your computer should organize itself.

Nexus is an AI-powered desktop file management application that intelligently organizes, categorizes, renames, and helps users find files based on their meaning rather than traditional file extensions.

Built as a startup-style MVP, Nexus demonstrates how AI can simplify digital file management by automatically reducing clutter, organizing documents into meaningful categories, and providing an intuitive desktop organization experience.

---

## Features

- Intelligent file organization
- AI-inspired semantic file categorization
- Smart file renaming
- Semantic search using filename and content matching
- Duplicate file detection
- File Health Dashboard
- One-click organization with Undo support
- Cleanup recommendations for unused and duplicate files

---

## Dashboard

The dashboard provides an overview of your computer's file health, including:

- Files Scanned
- Organization Score
- Duplicate Files
- Untitled Files
- Recoverable Storage Space
- Recent Organization Activity

---

## Tech Stack

**Frontend**
- React
- TypeScript
- Vite

**Backend**
- Python
- FastAPI
- Pydantic

---

## Project Vision

Traditional operating systems organize files by folders and file extensions.

Nexus takes a different approach by organizing files based on their purpose and content, making it easier for users to find documents without remembering exact filenames or locations.

The long-term vision is to create an AI Digital Housekeeper capable of understanding, organizing, and maintaining a user's digital workspace automatically.

---

## Future Roadmap

- Local LLM integration
- OCR support for scanned documents
- Natural language file search
- AI-generated folder suggestions
- Automatic background organization
- Cloud storage integration
- Cross-platform desktop application using Tauri
- Intelligent file summaries

---

# Run Locally

Install frontend dependencies:

```bash
npm install
```

Create a Python virtual environment:

```bash
python -m venv .venv
```

Activate the environment:

**Windows**

```bash
.venv\Scripts\activate
```

Install backend dependencies:

```bash
pip install fastapi uvicorn pydantic
```
Run the backend manually from the workspace root:
```bash
python -m uvicorn backend.main:app --reload --port 8000
```

Run the application:

```bash
npm run dev
```

or press **Ctrl + Shift + B** if your project is configured with a build task.

Finally, set the scan path inside the application to the folder you want Nexus to inspect and organize.

---

## Repository Structure

```
frontend/
backend/
public/
src/
README.md
```

---

## License

This project is intended for educational, research, and portfolio purposes.

---

## Author

Developed by **Arya Hegde**

Computer Science Engineering (AI & ML)


