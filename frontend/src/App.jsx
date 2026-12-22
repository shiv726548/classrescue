import React, { useEffect, useState, useCallback } from "react";
import { Loader2, AlertCircle } from "lucide-react";
import {
  applyPreview,
  fetchState,
  login,
  previewMessage,
  resetAll,
  undoLast,
} from "./api.js";
import LoginScreen from "./components/LoginScreen.jsx";
import Header from "./components/Header.jsx";
import TimetableGrid from "./components/TimetableGrid.jsx";
import SidePanel from "./components/SidePanel.jsx";
import NoticeBox from "./components/NoticeBox.jsx";
import HistoryList from "./components/HistoryList.jsx";

function buildClarifiedMessage(original, chosen) {
  const text = (original || "").trim();
  if (!text) return `${chosen} is unavailable today`;
  if (/\b(sir|ma'?am|madam|teacher|faculty|professor)\b/i.test(text)) {
    return text.replace(/\b(sir|ma'?am|madam|teacher|faculty|professor)\b/i, chosen);
  }
  if (/\blab\b/i.test(text) && /^lab\b/i.test(chosen)) {
    return text.replace(/\blab\b/i, chosen);
  }
  if (/\b(room|classroom)\b/i.test(text)) {
    return text.replace(/\b(room|classroom)\b/i, chosen);
  }
  return `${chosen} — ${text}`;
}

export default function App() {
  const [authStatus, setAuthStatus] = useState("checking"); // checking | anon | ok
  const [state, setState] = useState(null);
  const [globalError, setGlobalError] = useState("");

  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [applying, setApplying] = useState(false);
  const [headerBusy, setHeaderBusy] = useState(false);

  const loadState = useCallback(async () => {
    try {
      const data = await fetchState();
      setState(data);
      setAuthStatus("ok");
      setGlobalError("");
    } catch (err) {
      if (err.status === 401) {
        setAuthStatus("anon");
      } else {
        setGlobalError(err.message || "Could not load timetable state.");
        setAuthStatus("ok");
      }
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  async function handleLogin(code) {
    await login(code);
    await loadState();
  }

  async function handlePreview(textToSend) {
    const clean = (textToSend ?? message).trim();
    if (!clean) return;
    setPreviewLoading(true);
    setPreviewError("");
    try {
      const res = await previewMessage(clean);
      setPreview(res);
    } catch (err) {
      if (err.status === 401) {
        setAuthStatus("anon");
        return;
      }
      setPreviewError(err.message || "Failed to analyze message.");
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleApply() {
    if (!preview?.preview_id) return;
    setApplying(true);
    setPreviewError("");
    try {
      const next = await applyPreview(preview.preview_id);
      setState(next);
      setPreview(null);
      setMessage("");
    } catch (err) {
      if (err.status === 401) {
        setAuthStatus("anon");
        return;
      }
      setPreviewError(err.message || "Could not apply this preview.");
      if (err.status === 409) {
        // Refresh state in case preview became stale
        loadState();
      }
    } finally {
      setApplying(false);
    }
  }

  function handleDiscard() {
    setPreview(null);
    setPreviewError("");
  }

  function handlePickExample(ex) {
    setMessage(ex);
    handlePreview(ex);
  }

  function handlePickOption(opt) {
    const nextMsg = buildClarifiedMessage(message, opt).slice(0, 300);
    setMessage(nextMsg);
    handlePreview(nextMsg);
  }

  async function handleUndo() {
    setHeaderBusy(true);
    setGlobalError("");
    try {
      const next = await undoLast();
      setState(next);
      setPreview(null);
      setPreviewError("");
    } catch (err) {
      setGlobalError(err.message || "Could not undo.");
    } finally {
      setHeaderBusy(false);
    }
  }

  async function handleReset() {
    setHeaderBusy(true);
    setGlobalError("");
    try {
      const next = await resetAll();
      setState(next);
      setPreview(null);
      setPreviewError("");
      setMessage("");
    } catch (err) {
      setGlobalError(err.message || "Could not reset timetable.");
    } finally {
      setHeaderBusy(false);
    }
  }

  if (authStatus === "checking") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 gap-2 text-sm">
        <Loader2 className="h-4 w-4 animate-spin text-indigo-600" aria-hidden="true" />
        Loading ClassRescue...
      </div>
    );
  }

  if (authStatus === "anon") {
    return <LoginScreen onLogin={handleLogin} />;
  }

  const activeNoticeText = preview?.solution?.notice_text || state?.last_notice_text || "";
  const isNoticePreview = Boolean(preview?.solution?.notice_text);
  const previewAffectedIds = preview?.solution?.affected_entry_ids || [];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Header
        canUndo={Boolean(state?.can_undo)}
        busy={headerBusy || applying}
        onUndo={handleUndo}
        onReset={handleReset}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
        {globalError && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{globalError}</span>
          </div>
        )}

        {!state ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
            Loading timetable...
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-8 space-y-5">
              <TimetableGrid
                slots={state.slots}
                slotLabels={state.slot_labels}
                classes={state.classes}
                timetable={state.timetable}
                extraAvailability={state.extra_availability}
                unavailability={state.unavailability}
                previewAffectedIds={previewAffectedIds}
              />

              <NoticeBox text={activeNoticeText} isPreview={isNoticePreview} />

              <HistoryList history={state.history} />
            </div>

            <div className="lg:col-span-4 lg:sticky lg:top-20">
              <SidePanel
                message={message}
                onMessageChange={setMessage}
                onSubmit={handlePreview}
                onPickExample={handlePickExample}
                onPickOption={handlePickOption}
                preview={preview}
                loading={previewLoading}
                applying={applying}
                error={previewError}
                onApply={handleApply}
                onDiscard={handleDiscard}
              />
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
