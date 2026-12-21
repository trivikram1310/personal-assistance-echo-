
import { useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowLeft,
  FileText,
  Loader2,
  Menu,
  MessageCircle,
  Mic,
  MicOff,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

import LivingPortrait from "./components/LivingPortrait";
import { api, type Chat, type Message } from "./services";

type Page = "home" | "conversation";

function ChatWorkspace() {
  const [chats, setChats] = useState<Chat[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(true);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [fileName, setFileName] = useState("");

  const bottom = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognition = useRef<any>(null);

  const activeChat = useMemo(
    () => chats.find((chat) => chat.id === active),
    [chats, active]
  );

  useEffect(() => {
    api.chats()
      .then(async (list) => {
        setChats(list);

        if (list.length) {
          setActive(list[0].id);
          setMessages(await api.messages(list[0].id));
        }
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  const newChat = async () => {
    try {
      const chat = await api.createChat();
      setChats((old) => [chat, ...old]);
      setActive(chat.id);
      setMessages([]);
      setError("");
      setFileName("");
      setMobileMenu(false);
      inputRef.current?.focus();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const chooseChat = async (id: number) => {
    try {
      setActive(id);
      setMessages(await api.messages(id));
      setError("");
      setMobileMenu(false);
      setFileName("");
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const send = async (text = input) => {
    const value = text.trim();

    if (!value || busy) return;

    let id = active;

    if (!id) {
      try {
        const chat = await api.createChat(value.slice(0, 42));
        setChats((old) => [chat, ...old]);
        setActive(chat.id);
        id = chat.id;
      } catch (e) {
        setError((e as Error).message);
        return;
      }
    }

    setInput("");
    setError("");
    setMessages((old) => [
      ...old,
      { role: "user", content: value },
    ]);

    setBusy(true);

    try {
      const result = await api.send(id, value);

      setMessages((old) => [
        ...old,
        { role: "assistant", content: result.reply },
      ]);

      setChats((old) =>
        old.map((chat) =>
          chat.id === id ? { ...chat, title: result.title } : chat
        )
      );

      if (speaking && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();

        const utterance = new SpeechSynthesisUtterance(result.reply);
        utterance.lang = "en-US";
        window.speechSynthesis.speak(utterance);
      }
    } catch (e) {
      setError((e as Error).message);
      setMessages((old) => old.slice(0, -1));
      setInput(value);
    } finally {
      setBusy(false);
    }
  };

  const upload = async (file?: File) => {
    if (!file) return;

    if (
      file.type !== "application/pdf" &&
      !file.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Please choose a PDF file.");
      return;
    }

    let id = active;

    if (!id) {
      try {
        const chat = await api.createChat(`PDF: ${file.name}`);
        setChats((old) => [chat, ...old]);
        setActive(chat.id);
        id = chat.id;
      } catch (e) {
        setError((e as Error).message);
        return;
      }
    }

    setBusy(true);
    setError("");

    try {
      const result = await api.upload(id, file);
      setFileName(result.filename);

      setMessages((old) => [
        ...old,
        { role: "assistant", content: result.message },
      ]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const toggleVoice = () => {
    const SR =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;

    if (!SR) {
      setError("Speech recognition is not supported. Try Google Chrome.");
      return;
    }

    if (listening) {
      recognition.current?.stop();
      setListening(false);
      return;
    }

    const rec = new SR();
    recognition.current = rec;
    rec.lang = "en-US";
    rec.interimResults = true;
    rec.continuous = false;

    rec.onresult = (event: any) => {
      let transcript = "";

      for (
        let i = event.resultIndex;
        i < event.results.length;
        i++
      ) {
        transcript += event.results[i][0].transcript;
      }

      setInput(transcript);

      if (event.results[event.results.length - 1].isFinal) {
        setListening(false);
        void send(transcript);
      }
    };

    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);

    rec.start();
    setListening(true);
  };

  const removeChat = async (id: number) => {
    try {
      await api.deleteChat(id);

      const next = chats.filter((chat) => chat.id !== id);
      setChats(next);

      if (active === id) {
        setActive(next[0]?.id ?? null);
        setMessages(
          next[0] ? await api.messages(next[0].id) : []
        );
        setFileName("");
      }
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <section className="chat-section" id="talk">
      <div className="workspace-frame">

        <aside className={`workspace-sidebar ${mobileMenu ? "open" : ""}`}>
          <div className="sidebar-brand">
            <span className="brand-mark">E</span>
            <span>ECHO <small>WORKSPACE</small></span>

            <button
              className="mobile-close"
              onClick={() => setMobileMenu(false)}
            >
              <X />
            </button>
          </div>

          <button className="new-chat" onClick={newChat}>
            <Plus size={17} /> New conversation
          </button>

          <div className="history-label">RECENT CONVERSATIONS</div>

          <div className="history-list">
            {chats.map((chat) => (
              <div
                key={chat.id}
                className={`history-item ${
                  active === chat.id ? "selected" : ""
                }`}
              >
                <button onClick={() => void chooseChat(chat.id)}>
                  <MessageCircle size={15} />
                  <span>{chat.title}</span>
                </button>

                <button
                  className="delete-chat"
                  title="Delete conversation"
                  onClick={() => void removeChat(chat.id)}
                >
                  <X size={13} />
                </button>
              </div>
            ))}

            {!chats.length && (
              <p className="empty-history">
                Your conversations will appear here.
              </p>
            )}
          </div>

          <div className="sidebar-bottom">
            <span className="online-dot" />
            GEMINI CONNECTION
            <span className="sidebar-version">ECHO 1.0</span>
          </div>
        </aside>

        <div className="chat-main">

          <header className="chat-topbar">
            <button
              className="mobile-menu"
              onClick={() => setMobileMenu((v) => !v)}
            >
              <Menu />
            </button>

            <div>
              <strong>{activeChat?.title || "New conversation"}</strong>
              <span><i /> ECHO is ready</span>
            </div>

            <button
              className={`voice-output ${speaking ? "enabled" : ""}`}
              title={speaking ? "Mute replies" : "Enable spoken replies"}
              onClick={() => setSpeaking((v) => !v)}
            >
              {speaking ? <Volume2 size={18} /> : <VolumeX size={18} />}
            </button>
          </header>

          <div className="messages-area">
            {!messages.length && !busy ? (
              <div className="welcome-chat">
                <div className="welcome-orb">
                  <Sparkles size={26} />
                </div>

                <span className="eyebrow">HELLO, I'M ECHO</span>

                <h3>
                  What are we<br />
                  <em>exploring today?</em>
                </h3>

                <p>
                  Ask me anything, or bring a PDF into the conversation.
                </p>

                <div className="suggestions">
                  <button
                    onClick={() =>
                      void send("Explain artificial intelligence simply.")
                    }
                  >
                    Explain AI
                  </button>

                  <button
                    onClick={() =>
                      void send("Give me a React learning plan.")
                    }
                  >
                    Learning plan
                  </button>

                  <button onClick={() => fileRef.current?.click()}>
                    <FileText size={14} /> Analyse a PDF
                  </button>
                </div>
              </div>
            ) : (
              <div className="message-stack">
                {messages.map((message, index) => (
                  <div
                    className={`message ${message.role}`}
                    key={message.id ?? index}
                  >
                    <div className="message-avatar">
                      {message.role === "assistant" ? (
                        <Sparkles size={15} />
                      ) : (
                        "YOU"
                      )}
                    </div>

                    <div className="message-body">
                      <span className="message-author">
                        {message.role === "assistant" ? "ECHO" : "YOU"}
                      </span>
                      <p>{message.content}</p>
                    </div>
                  </div>
                ))}

                {busy && (
                  <div className="message assistant">
                    <div className="message-avatar">
                      <Sparkles size={15} />
                    </div>

                    <div className="message-body">
                      <span className="message-author">ECHO</span>
                      <div className="typing">
                        <i /><i /><i />
                      </div>
                    </div>
                  </div>
                )}

                <div ref={bottom} />
              </div>
            )}
          </div>

          <div className="composer-wrap">
            {fileName && (
              <div className="attached-file">
                <FileText size={14} />
                {fileName}
                <button onClick={() => setFileName("")}>
                  <X size={13} />
                </button>
              </div>
            )}

            {error && (
              <div className="chat-error">
                {error}
                <button onClick={() => setError("")}>
                  <X size={13} />
                </button>
              </div>
            )}

            <div className="composer">
              <textarea
                ref={inputRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Message ECHO..."
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
              />

              <div className="composer-actions">
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  hidden
                  onChange={(e) => void upload(e.target.files?.[0])}
                />

                <button
                  title="Upload PDF"
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                >
                  <Paperclip size={18} />
                </button>

                <button
                  title={listening ? "Stop voice input" : "Start voice input"}
                  className={listening ? "listening" : ""}
                  onClick={toggleVoice}
                  disabled={busy}
                >
                  {listening ? <MicOff size={18} /> : <Mic size={18} />}
                </button>

                <button
                  className="send-button"
                  onClick={() => void send()}
                  disabled={busy || !input.trim()}
                >
                  {busy ? (
                    <Loader2 className="spin" size={18} />
                  ) : (
                    <Send size={17} />
                  )}
                </button>
              </div>
            </div>

            <div className="composer-note">
              ECHO can make mistakes. Check important information.
              <span>{listening ? "LISTENING..." : "ENTER TO SEND"}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>("home");

  const goHome = () => {
    setPage("home");
    window.scrollTo({ top: 0, behavior: "smooth" });

    // Notify the portrait that Home has become visible.
    requestAnimationFrame(() => {
      window.dispatchEvent(new Event("resize"));
    });
  };

  const goConversation = () => {
    setPage("conversation");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const homeVisible = page === "home";

  const pageStyle = (visible: boolean): React.CSSProperties => ({
    visibility: visible ? "visible" : "hidden",
    pointerEvents: visible ? "auto" : "none",
    position: visible ? "relative" : "absolute",
    top: visible ? "auto" : 0,
    left: visible ? "auto" : 0,
    width: "100%",
    zIndex: visible ? 1 : 0,
  });

  return (
    <main className="page-shell">

      <nav className="navbar">
        <button className="nav-logo" onClick={goHome}>
          <span>E</span> ECHO<span className="logo-dot">.</span>
        </button>

        <div className="nav-links">
          <button onClick={goHome}>HOME</button>
          <button onClick={goConversation}>CONVERSATION</button>
        </div>

        <button className="contact-btn" onClick={goConversation}>
          TALK TO ECHO <ArrowRight size={16} />
        </button>
      </nav>

      {/* Home stays mounted to preserve the portrait animation. */}
      <div
        className="home-page"
        style={pageStyle(homeVisible)}
        aria-hidden={!homeVisible}
      >
        <section className="hero-section" id="home">
          <div className="hero-title-wrap">
            <motion.h1
              className="hero-heading"
              initial={{ opacity: 0, y: 40 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.8 }}
            >
              HI, I'M ECHO
            </motion.h1>
          </div>

          <LivingPortrait />

          <div className="hero-bottom">
            <p>
              YOUR PERSONAL AI COMPANION, BUILT TO THINK,
              UNDERSTAND AND MOVE WITH YOU.
            </p>

            <button className="contact-btn" onClick={goConversation}>
              START CONVERSATION <ArrowRight size={16} />
            </button>
          </div>

          <div className="scroll-cue">
            <span>YOUR INTELLIGENT COMPANION</span>
            <Sparkles size={16} />
          </div>
        </section>

        <section className="about-section">
          <div className="about-content">
            <span className="eyebrow light">MEET YOUR NEW ASSISTANT</span>

            <h2 className="hero-heading">ABOUT ECHO</h2>

            <p className="about-copy">
              ECHO is an intelligent AI assistant powered by Google Gemini.
              Ask questions, explore ideas, upload documents and interact
              using your voice. Your conversations are organised in one
              convenient workspace.
            </p>

            <button className="contact-btn" onClick={goConversation}>
              EXPLORE ECHO <ArrowRight size={16} />
            </button>
          </div>
        </section>

        <section className="capabilities-section">
          <span className="eyebrow">
            YOUR PERSONAL INTELLIGENCE PLATFORM
          </span>

          <h2>WHAT ECHO CAN DO</h2>

          <div className="capability-list">
            {[
              ["01", "Intelligent conversations", "Ask questions and get AI-powered answers."],
              ["02", "PDF intelligence", "Upload documents and understand their content."],
              ["03", "Voice interaction", "Speak to ECHO and hear its responses."],
              ["04", "Chat workspaces", "Create and manage separate conversations."],
              ["05", "Learning assistance", "Get help with programming, studies and ideas."],
            ].map(([number, title, description]) => (
              <article className="capability" key={number}>
                <span>{number}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
                <ArrowRight className="capability-arrow" />
              </article>
            ))}
          </div>

          <button className="contact-btn" onClick={goConversation}>
            TALK TO ECHO <ArrowRight size={16} />
          </button>
        </section>
      </div>

      {/* Conversation also stays mounted when navigating Home. */}
      <div
        className="conversation-page"
        style={pageStyle(!homeVisible)}
        aria-hidden={homeVisible}
      >
        <div className="conversation-heading">
          <button onClick={goHome}>
            <ArrowLeft size={17} /> BACK HOME
          </button>

          <div>
            <span className="eyebrow">YOUR PERSONAL AI WORKSPACE</span>
            <h1 className="hero-heading">LET'S TALK.</h1>
          </div>
        </div>

        <ChatWorkspace />
      </div>

      <footer className="footer">
        <button className="nav-logo" onClick={goHome}>
          <span>E</span> ECHO<span className="logo-dot">.</span>
        </button>

        <p>THINK CLEAR. MOVE FORWARD.</p>

        <button onClick={goConversation}>TALK TO ECHO</button>

        <small>© {new Date().getFullYear()} ECHO AI.</small>
      </footer>
    </main>
  );
}
