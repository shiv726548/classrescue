import React, { useEffect, useState, useCallback, useRef } from "react";
import { Loader2, AlertCircle } from "lucide-react";
import {
  applyPreview,
  fetchState,
  loginWithAccessCode,
  loginWithEmail,
  logout,
  previewMessage,
  resetAll,
  signupAccount,
  undoLast,
} from "./api.js";
import LoginScreen from "./components/LoginScreen.jsx";
import Sidebar from "./components/Sidebar.jsx";
import Header from "./components/Header.jsx";
import SummaryCards from "./components/SummaryCards.jsx";
import TimetableGrid from "./components/TimetableGrid.jsx";
import SidePanel from "./components/SidePanel.jsx";
import NoticeBox from "./components/NoticeBox.jsx";
import NoticesView from "./components/NoticesView.jsx";
import HistoryList from "./components/HistoryList.jsx";
import HelpView from "./components/HelpView.jsx";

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
  const [signedOutBanner, setSignedOutBanner] = useState(false);
  const [state, setState] = useState(null);
  const [globalError, setGlobalError] = useState("");
  const [activeView, setActiveView] = useState("dashboard"); // dashboard | timetable | history | notices | help

  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [applying, setApplying] = useState(false);
  const [headerBusy, setHeaderBusy] = useState(false);
  const [recentlyChangedIds, setRecentlyChangedIds] = useState([]);
  const highlightTimerRef = useRef(null);

  const flashChangedIds = useCallback((ids) => {
    if (!ids?.length) return;
    setRecentlyChangedIds(ids);
    if (highlightTimerRef.current) {
      clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = setTimeout(() => {
      setRecentlyChangedIds([]);
    }, 1400);
  }, []);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) clearTimeout(highlightTimerRef.current);
    };
  }, []);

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

  async function handleLoginEmail(email, password) {
    await loginWithEmail(email, password);
    setSignedOutBanner(false);
    setActiveView("dashboard");
    await loadState();
  }

  async function handleLoginCode(code) {
    await loginWithAccessCode(code);
    setSignedOutBanner(false);
    setActiveView("dashboard");
    await loadState();
  }

  async function handleSignup(payload) {
    await signupAccount(payload);
    setSignedOutBanner(false);
    setActiveView("dashboard");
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
    const affectedIds = preview?.solution?.affected_entry_ids || [];
    setApplying(true);
    setPreviewError("");
    try {
      const next = await applyPreview(preview.preview_id);
      setState(next);
      setPreview(null);
      setMessage("");
      flashChangedIds(affectedIds);
    } catch (err) {
      if (err.status === 401) {
        setAuthStatus("anon");
        return;
      }
      setPreviewError(err.message || "Could not apply this preview.");
      if (err.status === 409) {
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
    setActiveView("dashboard");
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
      setRecentlyChangedIds([]);
    } catch (err) {
      setGlobalError(err.message || "Could not reset timetable.");
    } finally {
      setHeaderBusy(false);
    }
  }

  async function handleLogout() {
    setHeaderBusy(true);
    try {
      await logout();
    } catch {
      // Clear local UI state even if network call fails
    } finally {
      setState(null);
      setPreview(null);
      setPreviewError("");
      setGlobalError("");
      setMessage("");
      setRecentlyChangedIds([]);
      setHeaderBusy(false);
      setSignedOutBanner(true);
      setAuthStatus("anon");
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
    return (
      <LoginScreen
        onLoginEmail={handleLoginEmail}
        onLoginCode={handleLoginCode}
        onSignup={handleSignup}
        signedOut={signedOutBanner}
      />
    );
  }

  const activeNoticeText = preview?.solution?.notice_text || state?.last_notice_text || "";
  const isNoticePreview = Boolean(preview?.solution?.notice_text);
  const previewAffectedIds = preview?.solution?.affected_entry_ids || [];
  const lastParserSource =
    preview?.parsed?.parser_source || state?.history?.[0]?.parser_source || null;

  return (
    <div className="min-h-screen bg-slate-50 flex">
      <Sidebar
        activeView={activeView}
        onSelect={setActiveView}
        onLogout={handleLogout}
        historyCount={state?.history?.length || 0}
        busy={headerBusy || applying}
      />

      <div className="flex-1 min-w-0 md:pl-60 flex flex-col">
        <Header
          canUndo={Boolean(state?.can_undo)}
          busy={headerBusy || applying}
          onUndo={handleUndo}
          onReset={handleReset}
          aiEnabled={Boolean(state?.ai_enabled)}
          lastParserSource={lastParserSource}
          signedInUser={state?.signed_in_user || "Coordinator"}
        />

        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-5 sm:py-6 pb-24 md:pb-8 space-y-5">
          {globalError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 shadow-sm"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{globalError}</span>
            </div>
          )}

          {!state ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500 shadow-sm">
              Loading timetable...
            </div>
          ) : activeView === "dashboard" ? (
            <div className="space-y-5">
              <SummaryCards timetable={state.timetable} />

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                <div className="xl:col-span-4 xl:sticky xl:top-20 order-1">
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

                <div className="xl:col-span-8 space-y-5 order-2">
                  <TimetableGrid
                    slots={state.slots}
                    slotLabels={state.slot_labels}
                    classes={state.classes}
                    timetable={state.timetable}
                    extraAvailability={state.extra_availability}
                    unavailability={state.unavailability}
                    previewAffectedIds={previewAffectedIds}
                    recentlyChangedIds={recentlyChangedIds}
                  />

                  <NoticeBox text={activeNoticeText} isPreview={isNoticePreview} />
                </div>
              </div>
            </div>
          ) : activeView === "timetable" ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Today&apos;s Timetable</h2>
                <p className="text-sm text-slate-500">
                  Full slot-by-slot schedule for SY-A and SY-B with substitute availability and active disruptions.
                </p>
              </div>
              <SummaryCards timetable={state.timetable} />
              <TimetableGrid
                slots={state.slots}
                slotLabels={state.slot_labels}
                classes={state.classes}
                timetable={state.timetable}
                extraAvailability={state.extra_availability}
                unavailability={state.unavailability}
                previewAffectedIds={previewAffectedIds}
                recentlyChangedIds={recentlyChangedIds}
              />
            </div>
          ) : activeView === "history" ? (
            <div className="space-y-5">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Disruption History</h2>
                <p className="text-sm text-slate-500">
                  Every disruption applied in this session, in reverse chronological order.
                </p>
              </div>
              <HistoryList history={state.history} />
            </div>
          ) : activeView === "notices" ? (
            <NoticesView
              previewNoticeText={preview?.solution?.notice_text || ""}
              history={state.history}
              onGoToDashboard={() => setActiveView("dashboard")}
            />
          ) : (
            <HelpView
              extraAvailability={state.extra_availability}
              onTryExample={handlePickExample}
            />
          )}
        </main>
      </div>
    </div>
  );
}
