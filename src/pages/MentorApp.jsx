import React, { useState, useRef, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ArrowUp,
  Square,
  Menu,
  X,
  Plus,
  Trash2,
  SquarePen,
  MessageSquare,
  User,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import { askGeminiFlash, GEMINI_MODEL } from "@/lib/geminiClient";
import { TawfiqBrandIcon } from "@/components/AuthLayout";
import { toast } from "sonner";

const SESSIONS_KEY = "tawfiq_gemini_chat_sessions_v1";

function loadSessions() {
  try {
    const raw = localStorage.getItem(SESSIONS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSessions(sessions) {
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions.slice(0, 50)));
  } catch {}
}

export default function MentorApp() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [sessions, setSessions] = useState(loadSessions);
  const [currentSessionId, setCurrentSessionId] = useState(() => {
    const existing = loadSessions();
    return existing[0]?.id || `sess_${Date.now()}`;
  });
  const [messages, setMessages] = useState(() => {
    const existing = loadSessions();
    return existing[0]?.messages || [];
  });
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const textareaRef = useRef(null);
  const bottomRef = useRef(null);
  const abortRef = useRef(null);
  const queryHandledRef = useRef(false);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const persistMessages = (sessionId, nextMessages) => {
    setSessions((prev) => {
      const title =
        nextMessages.find((m) => m.role === "user")?.content?.slice(0, 48) ||
        "New chat";
      const exists = prev.some((s) => s.id === sessionId);
      const updated = exists
        ? prev.map((s) =>
            s.id === sessionId ? { ...s, title, messages: nextMessages } : s
          )
        : [{ id: sessionId, title, messages: nextMessages }, ...prev];
      saveSessions(updated);
      return updated;
    });
  };

  const handleSend = async (overrideText, targetSessionId = currentSessionId, baseMessages = messages) => {
    const q = (overrideText ?? input).trim();
    if (!q || loading) return;

    setInput("");
    if (textareaRef.current) textareaRef.current.style.height = "auto";

    const userMsg = {
      id: `user-${Date.now()}`,
      role: "user",
      content: q,
    };

    const nextMessages = [...baseMessages, userMsg];
    setMessages(nextMessages);
    persistMessages(targetSessionId, nextMessages);

    setLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const { text } = await askGeminiFlash(q, nextMessages, controller.signal);
      const assistantMsg = {
        id: `model-${Date.now()}`,
        role: "assistant",
        content: text,
      };
      const withReply = [...nextMessages, assistantMsg];
      setMessages(withReply);
      persistMessages(targetSessionId, withReply);
    } catch (err) {
      if (err?.name !== "AbortError") {
        const msg = err?.message || "Failed to reach Gemini Flash.";
        toast.error(msg);
        const errMsg = {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `**Error:** ${msg}`,
        };
        const withErr = [...nextMessages, errMsg];
        setMessages(withErr);
        persistMessages(targetSessionId, withErr);
      }
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  };

  useEffect(() => {
    const q = searchParams.get("q");
    if (q && q.trim() && !queryHandledRef.current) {
      queryHandledRef.current = true;
      setSearchParams({}, { replace: true });
      const newId = `sess_${Date.now()}`;
      setCurrentSessionId(newId);
      setMessages([]);
      handleSend(q.trim(), newId, []);
    }
  }, [searchParams]);

  const handleStop = () => {
    abortRef.current?.abort();
    setLoading(false);
  };

  const handleNewChat = () => {
    if (loading) handleStop();
    const newId = `sess_${Date.now()}`;
    setCurrentSessionId(newId);
    setMessages([]);
    setInput("");
    setSidebarOpen(false);
  };

  const handleSelectSession = (session) => {
    if (loading) handleStop();
    setCurrentSessionId(session.id);
    setMessages(session.messages || []);
    setSidebarOpen(false);
  };

  const handleDeleteSession = (e, id) => {
    e.stopPropagation();
    setSessions((prev) => {
      const next = prev.filter((s) => s.id !== id);
      saveSessions(next);
      return next;
    });
    if (currentSessionId === id) handleNewChat();
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleInputChange = (e) => {
    setInput(e.target.value);
    e.target.style.height = "auto";
    e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
  };

  return (
    <div className="h-[100dvh] w-full bg-[#F7F5EF] text-[#2A261F] flex flex-col overflow-hidden font-sans">
      {/* Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
          />
          <aside className="relative w-72 max-w-[85vw] h-full bg-[#1C1F1D] text-[#ECEEEA] flex flex-col z-10 shadow-2xl">
            <div className="p-3.5 border-b border-white/10 flex items-center justify-between">
              <span className="font-serif font-bold text-sm text-white">Chats</span>
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 text-stone-400 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
                aria-label="Close sidebar"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3">
              <button
                type="button"
                onClick={handleNewChat}
                className="w-full h-10 px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Plus size={15} className="text-emerald-400" />
                <span>New chat</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-2 space-y-1">
              {sessions.length === 0 ? (
                <p className="py-8 text-center text-xs text-stone-500">No chats yet.</p>
              ) : (
                sessions.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => handleSelectSession(s)}
                    className={`group w-full px-3 py-2 rounded-xl text-xs flex items-center justify-between cursor-pointer ${
                      s.id === currentSessionId
                        ? "bg-[#134D37] text-white font-semibold"
                        : "text-stone-300 hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate pr-2">
                      <MessageSquare size={13} className="shrink-0" />
                      <span className="truncate">{s.title || "Chat"}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => handleDeleteSession(e, s.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 text-stone-400 hover:text-rose-400 cursor-pointer"
                      aria-label="Delete chat"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Top Header */}
      <header className="w-full bg-[#F7F5EF] border-b border-[#E8E2D6] px-3 sm:px-4 py-2.5 flex items-center justify-between shrink-0">
        <div className="flex-1 flex items-center gap-1">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="p-2 text-[#4A453C] hover:text-[#134D37] hover:bg-[#EBE5DB] rounded-xl cursor-pointer"
            aria-label="Open chat history"
          >
            <Menu size={18} />
          </button>
          <button
            type="button"
            onClick={handleNewChat}
            className="p-2 text-[#4A453C] hover:text-[#134D37] hover:bg-[#EBE5DB] rounded-xl cursor-pointer"
            aria-label="New chat"
          >
            <SquarePen size={16} />
          </button>
        </div>

        <div className="inline-flex items-center h-[34px] p-[2.5px] bg-[#EAE4D9] rounded-full border border-[#DFD8CC]">
          <Link
            to="/"
            className="px-3.5 h-full flex items-center justify-center rounded-full text-xs text-[#70685C] hover:text-[#2A261F] font-medium"
          >
            Tawfiq
          </Link>
          <div className="px-3.5 h-full flex items-center justify-center rounded-full bg-white text-[#134D37] font-bold text-xs shadow-xs">
            AI
          </div>
        </div>

        <div className="flex-1" />
      </header>

      {/* Messages Area */}
      <main className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 flex flex-col items-center">
        <div className="w-full max-w-2xl flex-1 flex flex-col">
          {messages.length === 0 ? (
            <div className="my-auto py-12 text-center flex flex-col items-center">
              <div className="w-14 h-14 rounded-2xl bg-[#134D37] text-[#F3E5AB] flex items-center justify-center mb-4">
                <TawfiqBrandIcon className="w-8 h-8" color="currentColor" />
              </div>
              <h1 className="font-serif text-2xl font-bold text-[#1C3B2B]">
                Tawfiq AI
              </h1>
              <p className="text-xs text-[#70685C] mt-1.5">
                Connected directly to <span className="font-medium text-[#134D37]">{GEMINI_MODEL}</span>
              </p>
            </div>
          ) : (
            <div className="space-y-4 pb-6">
              {messages.map((m) => {
                const isUser = m.role === "user";
                return (
                  <div
                    key={m.id}
                    className={`flex items-start gap-2.5 ${isUser ? "flex-row-reverse" : "flex-row"}`}
                  >
                    <div
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        isUser
                          ? "bg-[#1C3B2B] text-white"
                          : "bg-[#134D37] text-[#F3E5AB]"
                      }`}
                    >
                      {isUser ? (
                        <User size={14} />
                      ) : (
                        <TawfiqBrandIcon className="w-4 h-4" color="#F3E5AB" />
                      )}
                    </div>

                    <div
                      className={`max-w-[85%] px-4 py-2.5 rounded-2xl text-[14px] leading-relaxed ${
                        isUser
                          ? "bg-[#1C3B2B] text-white rounded-tr-xs whitespace-pre-wrap"
                          : "bg-white text-[#2A261F] rounded-tl-xs border border-[#E5DFD5]"
                      }`}
                    >
                      {isUser ? (
                        m.content
                      ) : (
                        <div className="prose prose-stone prose-sm max-w-none">
                          <ReactMarkdown>{m.content}</ReactMarkdown>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {loading && (
                <div className="flex items-start gap-2.5">
                  <div className="w-7 h-7 rounded-full bg-[#134D37] text-[#F3E5AB] flex items-center justify-center shrink-0">
                    <TawfiqBrandIcon className="w-4 h-4" color="#F3E5AB" />
                  </div>
                  <div className="px-4 py-3 rounded-2xl rounded-tl-xs bg-white border border-[#E5DFD5] text-xs text-[#70685C] flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#134D37] animate-pulse" />
                    <span>Thinking...</span>
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          )}
        </div>
      </main>

      {/* Prompt Composer */}
      <footer className="w-full bg-[#F7F5EF] border-t border-[#E8E2D6] px-3 sm:px-6 py-3 shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="max-w-2xl mx-auto flex items-center gap-2 bg-white rounded-full pl-4 pr-1.5 py-1.5 border border-[#DDD7CC] focus-within:border-[#134D37] focus-within:ring-2 focus-within:ring-[#134D37]/15"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            disabled={loading}
            placeholder="Message Tawfiq AI..."
            className="flex-1 bg-transparent px-1 py-1 text-[14px] text-[#2A261F] placeholder:text-[#9B9386] focus:outline-none resize-none max-h-32 disabled:opacity-50"
          />

          {loading ? (
            <button
              type="button"
              onClick={handleStop}
              className="w-9 h-9 rounded-full bg-[#9B1C1C] hover:bg-[#801414] text-white flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Stop"
            >
              <Square size={13} className="fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              className="w-9 h-9 rounded-full bg-[#134D37] hover:bg-[#0E3B2A] text-white flex items-center justify-center shrink-0 disabled:opacity-25 cursor-pointer"
              aria-label="Send"
            >
              <ArrowUp size={16} strokeWidth={2.2} />
            </button>
          )}
        </form>
      </footer>
    </div>
  );
}
