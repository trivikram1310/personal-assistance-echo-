from __future__ import annotations

import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from pypdf import PdfReader

load_dotenv()
BASE_DIR = Path(__file__).resolve().parent.parent
DATABASE_URL = os.getenv("DATABASE_URL", "")  # Postgres; SQLite is used when empty
# Vercel only allows writes to /tmp, and files there are temporary.
DEFAULT_DB = "/tmp/echo_ai.db" if os.getenv("VERCEL") else str(BASE_DIR / "echo_ai.db")
DB_PATH = Path(os.getenv("DATABASE_PATH", DEFAULT_DB))
DB_PATH.parent.mkdir(parents=True, exist_ok=True)
MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash")
API_KEY = os.getenv("GEMINI_API_KEY", "")
client = genai.Client(api_key=API_KEY) if API_KEY else None

app = FastAPI(title="ECHO AI API", version="1.0.0")
origins = [x.strip().rstrip("/") for x in os.getenv("FRONTEND_ORIGIN", "http://localhost:5173,http://127.0.0.1:5173").split(",") if x.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


class PostgresDB:
    """Lets the SQLite-style queries below (with ? placeholders) run on Postgres."""

    def __init__(self) -> None:
        import psycopg
        from psycopg.rows import dict_row

        self.con = psycopg.connect(DATABASE_URL, row_factory=dict_row, prepare_threshold=None)

    def __enter__(self) -> "PostgresDB":
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        try:
            if exc_type is None:
                self.con.commit()
            else:
                self.con.rollback()
        finally:
            self.con.close()

    def execute(self, sql: str, params: tuple = ()) -> Any:
        return self.con.execute(sql.replace("?", "%s"), params)

    def commit(self) -> None:
        self.con.commit()


def db() -> Any:
    if DATABASE_URL:
        return PostgresDB()
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    return con


def init_db() -> None:
    id_type = "BIGSERIAL PRIMARY KEY" if DATABASE_URL else "INTEGER PRIMARY KEY AUTOINCREMENT"
    with db() as con:
        con.execute(f"""CREATE TABLE IF NOT EXISTS conversations (
            id {id_type},
            owner_id TEXT NOT NULL,
            title TEXT NOT NULL DEFAULT 'New conversation',
            document_name TEXT,
            document_text TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )""")
        con.execute(f"""CREATE TABLE IF NOT EXISTS messages (
            id {id_type},
            conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            created_at TEXT NOT NULL
        )""")
        con.execute("CREATE INDEX IF NOT EXISTS idx_conversations_owner ON conversations(owner_id, updated_at DESC)")
        con.execute("CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id, id)")
        con.commit()


@app.on_event("startup")
def startup() -> None:
    init_db()


class CreateConversation(BaseModel):
    owner_id: str = Field(min_length=8, max_length=100)
    title: str = Field(default="New conversation", max_length=100)


class ChatRequest(BaseModel):
    owner_id: str = Field(min_length=8, max_length=100)
    text: str = Field(min_length=1, max_length=20000)


def get_conversation(conversation_id: int, owner_id: str) -> sqlite3.Row:
    with db() as con:
        row = con.execute("SELECT * FROM conversations WHERE id=? AND owner_id=?", (conversation_id, owner_id)).fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Conversation not found for this browser user.")
    return row


def require_ai() -> genai.Client:
    if client is None:
        raise HTTPException(status_code=503, detail="Gemini is not configured. Add GEMINI_API_KEY to backend/.env and restart the server.")
    return client


def generate(prompt: str) -> str:
    try:
        response = require_ai().models.generate_content(model=MODEL, contents=prompt)
        answer = (response.text or "").strip()
        return answer or "I couldn't generate a response. Please try again."
    except HTTPException:
        raise
    except Exception as exc:
        message = str(exc)
        if "API_KEY_INVALID" in message or "API key not valid" in message:
            raise HTTPException(status_code=401, detail="Gemini API key is invalid. Check GEMINI_API_KEY in backend/.env.") from exc
        if "429" in message or "RESOURCE_EXHAUSTED" in message:
            raise HTTPException(status_code=429, detail="Gemini rate limit reached. Please wait a little and try again.") from exc
        raise HTTPException(status_code=502, detail=f"Gemini request failed: {message[:350]}") from exc


@app.get("/")
def root() -> dict[str, str]:
    return {"name": "ECHO AI API", "status": "online", "docs": "/docs"}


@app.get("/api/health")
def health() -> dict[str, Any]:
    return {"status": "ok", "gemini_configured": bool(API_KEY), "model": MODEL, "database": "postgres" if DATABASE_URL else "sqlite"}


@app.get("/api/conversations")
def list_conversations(owner_id: str) -> list[dict[str, Any]]:
    with db() as con:
        rows = con.execute("SELECT id,title,created_at FROM conversations WHERE owner_id=? ORDER BY updated_at DESC", (owner_id,)).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/conversations")
def create_conversation(body: CreateConversation) -> dict[str, Any]:
    stamp = now_iso()
    with db() as con:
        row = con.execute("INSERT INTO conversations(owner_id,title,created_at,updated_at) VALUES(?,?,?,?) RETURNING id,title,created_at", (body.owner_id, body.title.strip() or "New conversation", stamp, stamp)).fetchone()
        con.commit()
    return dict(row)


@app.get("/api/conversations/{conversation_id}/messages")
def list_messages(conversation_id: int, owner_id: str) -> list[dict[str, Any]]:
    get_conversation(conversation_id, owner_id)
    with db() as con:
        rows = con.execute("SELECT id,role,content,created_at FROM messages WHERE conversation_id=? ORDER BY id", (conversation_id,)).fetchall()
    return [dict(r) for r in rows]


@app.post("/api/conversations/{conversation_id}/chat")
def chat(conversation_id: int, body: ChatRequest) -> dict[str, str]:
    conversation = get_conversation(conversation_id, body.owner_id)
    user_text = body.text.strip()
    with db() as con:
        history = con.execute("SELECT role,content FROM messages WHERE conversation_id=? ORDER BY id DESC LIMIT 12", (conversation_id,)).fetchall()
    history_text = "\n".join(f"{r['role'].upper()}: {r['content']}" for r in reversed(history))
    document = conversation["document_text"] or ""
    doc_context = ""
    if document:
        # Keep the prompt bounded so a large PDF cannot overflow the model context.
        doc_context = f"\n\nACTIVE PDF: {conversation['document_name']}\nPDF CONTENT (primary source for questions about this document):\n{document[:85000]}\nEND PDF CONTENT\n"
    prompt = f"""You are ECHO, a helpful, clear, friendly English-speaking AI assistant.\n
Rules:\n- Answer the user's actual question directly and accurately.\n- When the user asks to summarize the uploaded PDF, summarize only information present in that PDF. Do not invent facts.\n- When the user asks a question about the uploaded PDF, use the PDF as the primary source. If the answer is not in the PDF, clearly say it is not covered in the PDF, then answer using general knowledge rather than refusing.\n- For unrelated general questions, answer normally using your general knowledge.\n- Use readable formatting and practical examples when helpful.\n- Do not claim to perform actions you cannot perform.\n{doc_context}\nRECENT CONVERSATION:\n{history_text or '(No earlier messages)'}\n\nUSER: {user_text}\n\nECHO:"""
    answer = generate(prompt)
    stamp = now_iso()
    with db() as con:
        con.execute("INSERT INTO messages(conversation_id,role,content,created_at) VALUES(?,?,?,?)", (conversation_id, "user", user_text, stamp))
        con.execute("INSERT INTO messages(conversation_id,role,content,created_at) VALUES(?,?,?,?)", (conversation_id, "assistant", answer, stamp))
        title_row = con.execute("SELECT title FROM conversations WHERE id=?", (conversation_id,)).fetchone()
        title = title_row["title"]
        if title == "New conversation":
            title = user_text[:42] + ("…" if len(user_text) > 42 else "")
        con.execute("UPDATE conversations SET title=?,updated_at=? WHERE id=?", (title, stamp, conversation_id))
        con.commit()
    return {"reply": answer, "title": title}


@app.post("/api/conversations/{conversation_id}/upload")
async def upload_pdf(conversation_id: int, owner_id: str = Form(...), file: UploadFile = File(...)) -> dict[str, str]:
    conversation = get_conversation(conversation_id, owner_id)
    filename = Path(file.filename or "document.pdf").name
    if not filename.lower().endswith(".pdf") and file.content_type != "application/pdf":
        raise HTTPException(status_code=415, detail="Only PDF files are supported.")
    raw = await file.read()
    if len(raw) > 4 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="PDF is too large. Maximum upload size is 4 MB.")
    if not raw.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="The uploaded file does not appear to be a valid PDF.")
    try:
        import io
        reader = PdfReader(io.BytesIO(raw))
        pages = []
        for page in reader.pages:
            pages.append(page.extract_text() or "")
        text_content = "\n\n".join(pages).strip()
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not read this PDF: {str(exc)[:180]}") from exc
    if not text_content:
        raise HTTPException(status_code=422, detail="No selectable text was found. This PDF may be scanned; OCR is not included in this version.")
    text_content = text_content[:120000]
    prompt = f"You are ECHO. Summarize this uploaded PDF using only its contents. Organize the summary with a short overview, key points and important terms. Do not add outside facts.\n\nPDF: {filename}\nCONTENT:\n{text_content[:85000]}"
    summary = generate(prompt)
    stamp = now_iso()
    with db() as con:
        con.execute("UPDATE conversations SET document_name=?,document_text=?,updated_at=? WHERE id=? AND owner_id=?", (filename, text_content, stamp, conversation_id, owner_id))
        con.execute("INSERT INTO messages(conversation_id,role,content,created_at) VALUES(?,?,?,?)", (conversation_id, "assistant", f"I've read **{filename}** ({len(pages)} pages). Here's a summary based only on the document:\n\n{summary}\n\nYou can now ask me questions about this PDF, or ask me something unrelated.", stamp))
        con.commit()
    return {"filename": filename, "message": f"I've read **{filename}** ({len(pages)} pages). Here's a summary based only on the document:\n\n{summary}\n\nYou can now ask me questions about this PDF, or ask me something unrelated."}


@app.delete("/api/conversations/{conversation_id}")
def delete_conversation(conversation_id: int, owner_id: str) -> dict[str, bool]:
    get_conversation(conversation_id, owner_id)
    with db() as con:
        con.execute("DELETE FROM messages WHERE conversation_id=?", (conversation_id,))
        con.execute("DELETE FROM conversations WHERE id=? AND owner_id=?", (conversation_id, owner_id))
        con.commit()
    return {"ok": True}