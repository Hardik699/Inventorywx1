import { useEffect, useState } from "react";
import { X } from "lucide-react";

const prompts = [
  "What are you doing right now?",
  "Did you add any new users today?",
  "Have you checked the backup logs for today?",
  "Are any inventory approvals still pending?",
  "Did you remove access for anyone who has left?",
  "Is MFA turned on for every admin account?",
  "Have you checked system health today?",
  "Are the latest updates installed on all servers and workstations?",
  "Do role permissions still match each person's current job?",
  "Is any inventory item below the Qty 3 limit?",
];

const SHOW_DURATION_MS = 20000;
const MIN_GAP_MS = 10 * 60 * 1000;
const MAX_GAP_MS = 15 * 60 * 1000;

const randomGapMs = () => MIN_GAP_MS + Math.random() * (MAX_GAP_MS - MIN_GAP_MS);

export default function ItAiAssistant() {
  const [promptIndex, setPromptIndex] = useState(0);
  const [showTip, setShowTip] = useState(true);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (closed) return;
    const timer = window.setTimeout(() => {
      if (showTip) {
        setShowTip(false);
        return;
      }
      setPromptIndex((index) => (index + 1) % prompts.length);
      setShowTip(true);
    }, showTip ? SHOW_DURATION_MS : randomGapMs());
    return () => window.clearTimeout(timer);
  }, [showTip, closed]);

  if (closed) return null;

  return (
    <div className="fixed bottom-4 right-4 z-40 flex max-w-[calc(100vw-2rem)] items-end gap-3 sm:bottom-6 sm:right-6">
      {showTip && (
        <div
          role="status"
          className="relative mb-3 max-w-xs rounded-2xl border border-cyan-500/30 bg-slate-900/95 p-4 text-sm text-slate-200 shadow-xl shadow-cyan-500/10 backdrop-blur"
        >
          <button
            type="button"
            onClick={() => setShowTip(false)}
            aria-label="Hide tip"
            className="absolute right-2 top-2 rounded-md p-1 text-slate-500 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-3 w-3" />
          </button>
          <p className="pr-4 text-[11px] font-semibold uppercase tracking-wide text-cyan-300">IT Assistant</p>
          <p className="mt-1 leading-relaxed">{prompts[promptIndex]}</p>
        </div>
      )}

      <button
        type="button"
        onClick={() => setShowTip((visible) => !visible)}
        onDoubleClick={() => setClosed(true)}
        aria-label="IT assistant. Click to show or hide tips. Double-click to close."
        title="Click for tips, double-click to close"
        className="group relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-cyan-400/40 bg-gradient-to-br from-slate-800 to-blue-900 shadow-lg shadow-cyan-500/20 transition-transform hover:scale-105 animate-bounce [animation-duration:3s]"
      >
        <span className="absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 animate-ping rounded-full bg-cyan-400" />
        <svg viewBox="0 0 48 48" className="h-11 w-11" aria-hidden="true">
          <line x1="24" y1="6" x2="24" y2="11" stroke="#22d3ee" strokeWidth="2" strokeLinecap="round" />
          <circle cx="24" cy="5" r="2" fill="#67e8f9" />
          <rect x="10" y="11" width="28" height="22" rx="7" fill="#0f172a" stroke="#22d3ee" strokeWidth="1.5" />
          <circle className="origin-center animate-pulse" cx="19" cy="21" r="3" fill="#67e8f9" />
          <circle className="origin-center animate-pulse" cx="29" cy="21" r="3" fill="#67e8f9" />
          <path d="M18 27 Q24 31 30 27" fill="none" stroke="#67e8f9" strokeWidth="1.8" strokeLinecap="round" />
          <rect x="15" y="36" width="18" height="8" rx="3" fill="#1e3a8a" stroke="#22d3ee" strokeWidth="1" />
        </svg>
      </button>
    </div>
  );
}
