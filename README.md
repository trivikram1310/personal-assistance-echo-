# ECHO AI

A voice-first AI workspace with a portfolio-inspired animated landing page, Gemini chat, PDF summarization, PDF questions, browser speech input, spoken answers, and persistent chat workspaces.

## Stack

- Frontend: React 18, TypeScript, Vite, Tailwind CSS, Framer Motion, Lucide React
- Backend: FastAPI, Google Gemini API (`google-genai`), SQLite, pypdf
- Living portrait: the original WebGL portrait engine and picture IDs supplied in the interface prompt

## 1. Requirements

- Node.js 20.19+ or 22.12+
- Python 3.10+
- A Gemini API key from Google AI Studio
- Chrome or another browser supporting the Web Speech API for voice input

## 2. Configure Gemini

Open PowerShell in the project folder:

```powershell
cd backend
Copy-Item .env.example .env
notepad .env
```

Put your key in `GEMINI_API_KEY` and save. Keep `.env` private; never commit it or put the key in frontend code. The default model is `gemini-2.5-flash`. You can change `GEMINI_MODEL` in `backend/.env` to a model enabled for your API key.

## 3. Start the backend

Open a PowerShell terminal:

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

If PowerShell blocks activation, run this once in that terminal:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\.venv\Scripts\Activate.ps1
```

Check the backend at `http://127.0.0.1:8000/api/health` and API docs at `http://127.0.0.1:8000/docs`.

## 4. Start the frontend

Open a second PowerShell terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

## 5. Features

- **Chat:** Send messages to Gemini and keep conversation history in SQLite.
- **Workspaces:** Create, switch between, and delete conversations.
- **PDF:** Attach a PDF (up to 15 MB). ECHO extracts selectable text, summarizes only the document, and keeps the document as context for later questions in that conversation. Scanned PDFs without selectable text are not OCR-processed.
- **Voice:** Click the microphone to dictate. ECHO can read responses aloud; toggle the speaker icon to mute/unmute. Browser speech recognition may require Chrome and microphone permission.
- **Portrait:** The provided 3D portrait follows the pointer, blinks, reacts to interaction, and supports the supplied touch/drag behaviours when the source images and WebGL are available.

## Data and privacy note

The app creates a random browser owner ID and uses it to scope the local conversation list. This keeps different browser profiles/local-storage instances separate, but it is **not authentication** and is not suitable for protecting private multi-user data on a public deployment. Before public release, add real user authentication, server-side authorization, rate limiting, HTTPS, and a secure database. PDF text and chat history are stored in `backend/echo_ai.db` locally.

## Build the frontend

```powershell
cd frontend
npm run build
```

The production files are generated in `frontend/dist`.

## Environment variables

Backend (`backend/.env`):

- `GEMINI_API_KEY` — required
- `GEMINI_MODEL` — defaults to `gemini-2.5-flash`
- `DATABASE_PATH` — optional SQLite file path
- `FRONTEND_ORIGIN` — comma-separated allowed frontend origins

Frontend (`frontend/.env`, optional):

- `VITE_API_URL` — backend URL, defaults to `http://127.0.0.1:8000`

## Troubleshooting

- **Gemini is not configured:** set `GEMINI_API_KEY` in `backend/.env`, then restart Uvicorn.
- **CORS error:** set `FRONTEND_ORIGIN` to the exact frontend origin and restart the backend.
- **Voice not working:** use Chrome, allow microphone access, and use localhost or HTTPS.
- **Portrait missing:** confirm `/living-portrait.js` loads and check browser console/network errors. The supplied portrait image host must be reachable and permit cross-origin image access for WebGL textures.
- **PDF has no text:** this version supports text-based PDFs; OCR for scanned pages is not included.
