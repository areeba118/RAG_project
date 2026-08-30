import axios from 'axios';
import './App.css';
import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import Swal from 'sweetalert2';
import { GoogleLogin } from '@react-oauth/google';

const API_BASE = import.meta.env.VITE_API_BASE || 'http://127.0.0.1:8000';

/* ================= SweetAlert2 helpers (dark-theme matched) ================= */

const swalTheme = {
  background: 'var(--surface-solid)',
  color: 'var(--text-primary)',
};

// Small top toast for passive notifications (login, signup, delete, etc.)
const notifyToast = Swal.mixin({
  toast: true,
  position: 'top',
  showConfirmButton: false,
  timer: 3200,
  timerProgressBar: true,
  didOpen: (el) => {
    el.onmouseenter = Swal.stopTimer;
    el.onmouseleave = Swal.resumeTimer;
  },
  ...swalTheme,
});

const notifySuccess = (title, text = '') => notifyToast.fire({ icon: 'success', title, text });
const notifyError = (title, text = '') => notifyToast.fire({ icon: 'error', title, text, timer: 4200 });
const notifyInfo = (title, text = '') => notifyToast.fire({ icon: 'info', title, text });

// Centered confirmation dialog, replaces window.confirm()
const confirmDialog = async (title, text, confirmButtonText = 'Yes, continue', danger = true) => {
  const result = await Swal.fire({
    title,
    text,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText,
    cancelButtonText: 'Cancel',
    reverseButtons: true,
    confirmButtonColor: danger ? '#ef4444' : '#38bdf8',
    background: swalTheme.background,
    color: swalTheme.color,
  });
  return result.isConfirmed;
};

/* ================= Icons ================= */

const CheckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="20 6 9 17 4 12"></polyline>
  </svg>
);

const BrandMark = ({ size = 40 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M24 4L42 12V22C42 33.5 34.6 41.8 24 44C13.4 41.8 6 33.5 6 22V12L24 4Z" fill="url(#brandGrad)" opacity="0.18" />
    <path d="M24 4L42 12V22C42 33.5 34.6 41.8 24 44C13.4 41.8 6 33.5 6 22V12L24 4Z" stroke="url(#brandGrad)" strokeWidth="1.5" />
    <path d="M16 23.5L21.5 29L33 16" stroke="url(#brandGrad)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    <defs>
      <linearGradient id="brandGrad" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
        <stop stopColor="#38bdf8" />
        <stop offset="1" stopColor="#818cf8" />
      </linearGradient>
    </defs>
  </svg>
);

const ChatRailIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
  </svg>
);

const AnalyticsRailIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="20" x2="18" y2="10" />
    <line x1="12" y1="20" x2="12" y2="4" />
    <line x1="6" y1="20" x2="6" y2="14" />
  </svg>
);

const SessionsRailIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="2" y="3" width="20" height="14" rx="2" />
    <line x1="8" y1="21" x2="16" y2="21" />
    <line x1="12" y1="17" x2="12" y2="21" />
  </svg>
);

const LogoutRailIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

const SidebarToggleIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <line x1="9" y1="4" x2="9" y2="20" />
  </svg>
);

const DashboardIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="9" rx="1" />
    <rect x="14" y="3" width="7" height="5" rx="1" />
    <rect x="14" y="12" width="7" height="9" rx="1" />
    <rect x="3" y="16" width="7" height="5" rx="1" />
  </svg>
);

const AuditLogIcon = () => (
  <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 3.5h6a1 1 0 0 1 1 1V5h1.5A1.5 1.5 0 0 1 19 6.5v14A1.5 1.5 0 0 1 17.5 22h-11A1.5 1.5 0 0 1 5 20.5v-14A1.5 1.5 0 0 1 6.5 5H8v-.5a1 1 0 0 1 1-1z" />
    <path d="M9 12l2 2 4-4" />
    <line x1="8" y1="17" x2="16" y2="17" />
  </svg>
);

const CrownIcon = () => (
  <svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor">
    <path d="M3 19h18l-1.5-9-4.5 4-3-8-3 8-4.5-4L3 19z" />
  </svg>
);

const ThumbsUpIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3H14Z" />
    <path d="M7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3" />
  </svg>
);

const ThumbsDownIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3H10Z" />
    <path d="M17 2h3a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-3" />
  </svg>
);

const CopyIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
  </svg>
);

const SendIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <line x1="22" y1="2" x2="11" y2="13" />
    <polygon points="22 2 15 22 11 13 2 9 22 2" />
  </svg>
);

const TrashIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
  </svg>
);

const SunIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
);

const MoonIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z" />
  </svg>
);

const StopIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
    <rect x="6" y="6" width="12" height="12" rx="2"></rect>
  </svg>
);

const MicIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
    <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
    <line x1="12" y1="19" x2="12" y2="23"></line>
    <line x1="8" y1="23" x2="16" y2="23"></line>
  </svg>
);

const MicCancelIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
    <line x1="18" y1="6" x2="6" y2="18"></line>
    <line x1="6" y1="6" x2="18" y2="18"></line>
  </svg>
);

const MicPauseIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
    <rect x="6" y="4" width="4" height="16" rx="1"></rect>
    <rect x="14" y="4" width="4" height="16" rx="1"></rect>
  </svg>
);

const MicResumeIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
    <polygon points="6 4 20 12 6 20 6 4"></polygon>
  </svg>
);

const EyeIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"></path>
    <circle cx="12" cy="12" r="3"></circle>
  </svg>
);

const PasswordShowIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z"></path>
    <circle cx="12" cy="12" r="3"></circle>
  </svg>
);

const PasswordHideIcon = () => (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.27 21.27 0 0 1 5.06-6.06M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.27 21.27 0 0 1-4.22 5.94"></path>
    <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"></path>
    <line x1="1" y1="1" x2="23" y2="23"></line>
  </svg>
);

const SearchIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="11" cy="11" r="8" />
    <line x1="21" y1="21" x2="16.65" y2="16.65" />
  </svg>
);

const UploadCloudIcon = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20.39 18.39A5 5 0 0 0 18 9h-1.26A8 8 0 1 0 3 16.3" />
    <path d="M12 12v9" />
    <path d="M16 16l-4-4-4 4" />
  </svg>
);

const FilePdfIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
  </svg>
);

const FileExcelIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <path d="M9.5 12.5l5 5M14.5 12.5l-5 5" />
  </svg>
);

const TypingDots = () => (
  <div className="typing-dots" aria-label="AI is typing">
    <span></span><span></span><span></span>
  </div>
);

// Backend timestamps are always UTC but arrive without a timezone marker
// (Python's datetime.utcnow() serializes as "2026-08-03T04:44:00", no "Z").
// Without the "Z", JS's Date parser assumes local time and skips conversion
// entirely — this helper explicitly tags it as UTC first so it can then be
// converted to a specific target timezone below.
const asUtcDate = (iso) => {
  if (!iso) return null;
  const hasZone = /Z$|[+-]\d{2}:?\d{2}$/.test(iso);
  const d = new Date(hasZone ? iso : `${iso}Z`);
  return isNaN(d.getTime()) ? null : d;
};

// GlobalTech is a Pakistan-based deployment, so every displayed timestamp
// (chat messages, audit log, sessions, DB browser rows) is pinned to
// Pakistan Standard Time explicitly — rather than whatever timezone the
// viewing browser/OS happens to be set to. PKT is UTC+5 with no DST, so
// this stays correct year-round without any seasonal adjustment logic.
const APP_TIMEZONE = 'Asia/Karachi';

const formatTime = (iso) => {
  const d = asUtcDate(iso);
  return d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: APP_TIMEZONE }) : '';
};

const formatDateTime = (iso) => {
  const d = asUtcDate(iso);
  return d
    ? d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: APP_TIMEZONE })
    : '';
};

/* ================= Validation ================= */

const EMAIL_REGEX = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
const PASSWORD_SPECIAL = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?~`]/;

function validateEmail(email) {
  if (!email) return 'Email is required.';
  if (!EMAIL_REGEX.test(email.trim())) return 'Enter a valid email address (e.g. you@company.com).';
  return '';
}

function validatePassword(password) {
  if (!password) return 'Password is required.';
  if (password.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Z]/.test(password)) return 'Password must include at least one capital letter.';
  if (!PASSWORD_SPECIAL.test(password)) return 'Password must include at least one special character.';
  return '';
}

const META_MARKER = '\n[[META]]';
const ECOM_META_MARKER = '\n[[META]]';

// Decides whether a result set has a clear "one label column + one numeric
// column" shape worth charting. Returns null if not — callers just skip
// the chart in that case and show the table only.
function getChartData(cols, rows) {
  if (!cols || cols.length < 2 || !rows || rows.length === 0 || rows.length > 20) return null;
  const isNumeric = (v) => v !== null && v !== '' && v !== undefined && !isNaN(Number(v));
  let labelCol = null;
  let valueCol = null;
  for (const col of cols) {
    const allNumeric = rows.every((r) => isNumeric(r[col]));
    if (allNumeric && !valueCol) valueCol = col;
    else if (!allNumeric && !labelCol) labelCol = col;
  }
  if (!labelCol || !valueCol) return null;
  return { labelCol, valueCol };
}

/* ================= Currency formatting =================
 * Single implicit currency across the whole app (USD) — there's no
 * per-row currency stored anywhere in the schema, so this is a display-
 * only concern, not a data-model one. Centralized here so every table/
 * chart formats money the same way instead of ad-hoc `$${...}` string
 * concatenation scattered around the component.
 */
const moneyFormatterUSD = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const formatMoney = (value, currency = 'PKR') => {
  const num = Number(value);
  if (isNaN(num)) return String(value);
  if (currency === 'PKR') {
    return `Rs. ${num.toLocaleString('en-PK', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  }
  return moneyFormatterUSD.format(num);
};

// Column-name heuristic for "is this a money value" — covers both the
// admin DB browser's known column names (price, cost, unit_price) and
// the e-commerce agent's LLM-generated aliases (total_revenue,
// avg_order_value, total_margin, etc.) without needing a fixed list.
const isMoneyColumn = (col) => /price|cost|revenue|margin/i.test(col || '');

/* ================= Audit log styling =================
 * Maps an audit action name (e.g. "user_approved", "user_promoted") to a
 * small icon + color so the log reads at a glance instead of as a wall of
 * identical rows. Matches by substring so it doesn't need to know every
 * exact action name the backend might log — new action types still get a
 * sensible neutral fallback instead of breaking the page.
 */
const AUDIT_ACTION_STYLES = [
  { match: 'approve', icon: '✓', color: 'var(--success)', bg: 'rgba(16, 185, 129, 0.14)' },
  { match: 'reject', icon: '✕', color: 'var(--danger)', bg: 'rgba(239, 68, 68, 0.14)' },
  { match: 'delete', icon: '🗑', color: 'var(--danger)', bg: 'rgba(239, 68, 68, 0.14)' },
  { match: 'promote', icon: '★', color: '#818cf8', bg: 'rgba(129, 140, 248, 0.16)' },
  { match: 'revoke', icon: '⛔', color: 'var(--warning)', bg: 'rgba(245, 158, 11, 0.14)' },
  { match: 'login', icon: '➜', color: 'var(--accent-cyan)', bg: 'rgba(56, 189, 248, 0.12)' },
];

const getAuditStyle = (action = '') => {
  const lower = action.toLowerCase();
  return (
    AUDIT_ACTION_STYLES.find((s) => lower.includes(s.match)) ||
    { icon: '•', color: 'var(--accent-cyan)', bg: 'rgba(56, 189, 248, 0.12)' }
  );
};

/* ================= Date/time cell formatting =================
 * Raw values like "2024-08-14T07:20:54" read as one dense blob. This
 * detects any ISO-8601-shaped string value (regardless of column name —
 * covers signup_date, order_date, created_at, uploaded_at, and any
 * LLM-generated date alias) and renders it as a clean two-line stack:
 * the date on top, the time (converted to the viewer's local timezone,
 * same as the chat message timestamps) in smaller muted text below —
 * instead of one long unbroken ISO string.
 */
const ISO_DATETIME_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

const DateTimeCell = ({ value }) => {
  const d = asUtcDate(value);
  if (!d) return String(value);
  const datePart = d.toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric', timeZone: APP_TIMEZONE });
  const timePart = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', timeZone: APP_TIMEZONE });
  return (
    <span style={{ display: 'inline-flex', flexDirection: 'column', lineHeight: 1.35 }}>
      <span>{datePart}</span>
      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
        {timePart} PKT
      </span>
    </span>
  );
};

// Long text (review bodies, etc.) was being silently cut off at 60 chars
// with no way to read the rest. This makes truncated cells clickable —
// opening the full text in the same SweetAlert2 modal style used
// elsewhere in the app (confirm dialogs, row-edit forms) rather than
// introducing a separate UI pattern just for this. Uses Swal's `text`
// option (not `html`) so arbitrary user-entered content is never
// interpreted as markup.
const TruncatedTextCell = ({ text }) => {
  const openFullText = () => {
    Swal.fire({
      title: 'Full text',
      text,
      width: 560,
      background: swalTheme.background,
      color: swalTheme.color,
      confirmButtonColor: '#38bdf8',
      confirmButtonText: 'Close',
    });
  };
  return (
    <span
      onClick={openFullText}
      title="Click to view full text"
      style={{
        cursor: 'pointer',
        textDecoration: 'underline dotted',
        textUnderlineOffset: '3px',
        textDecorationColor: 'var(--text-muted)',
      }}
    >
      {text.slice(0, 60)}…
    </span>
  );
};

// Shared cell renderer for both the DB browser table and the e-commerce
// chat results table: date/time values get the stacked date+time
// treatment, money columns get currency formatting, long text becomes
// click-to-expand, everything else falls back to plain text.
const formatCellValue = (col, value, currency = 'USD') => {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string' && ISO_DATETIME_REGEX.test(value)) return <DateTimeCell value={value} />;
  if (isMoneyColumn(col) && !isNaN(Number(value))) return formatMoney(value, currency);
  const str = String(value);
  return str.length > 60 ? <TruncatedTextCell text={str} /> : str;
};

/* ================= Reusable chart primitives ================= */

const Donut = ({ segments, size = 128, thickness = 16 }) => {
  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, s) => sum + s.value, 0);
  let offsetAccum = 0;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="donut-svg">
      <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--border-subtle)" strokeWidth={thickness} />
      {total > 0 && segments.map((s, i) => {
        if (s.value === 0) return null;
        const fraction = s.value / total;
        const dash = fraction * circumference;
        const rotation = (offsetAccum / total) * 360 - 90;
        offsetAccum += s.value;
        return (
          <circle
            key={i}
            cx={size / 2} cy={size / 2} r={radius}
            fill="none" stroke={s.color} strokeWidth={thickness}
            strokeDasharray={`${dash} ${circumference - dash}`}
            strokeLinecap="round"
            transform={`rotate(${rotation} ${size / 2} ${size / 2})`}
          />
        );
      })}
    </svg>
  );
};

const DonutWithLegend = ({ segments, centerLabel }) => {
  const total = segments.reduce((s, x) => s + x.value, 0);
  return (
    <div className="donut-block">
      <div className="donut-visual">
        <Donut segments={segments} />
        <div className="donut-center">
          <span className="donut-center-value">{total}</span>
          <span className="donut-center-label">{centerLabel}</span>
        </div>
      </div>
      <div className="donut-legend">
        {segments.map((s, i) => {
          const pct = total > 0 ? Math.round((s.value / total) * 100) : 0;
          return (
            <div className="donut-legend-item" key={i}>
              <span className="dot" style={{ background: s.color }}></span>
              <span className="donut-legend-label">{s.label}</span>
              <span className="donut-legend-value">{s.value} ({pct}%)</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

const RevenueTrendChart = ({ data, height = 220 }) => {
  if (!data || data.length === 0) return <p className="empty-text">Not enough order history yet.</p>;

  const width = 640;
  const padding = { top: 16, right: 16, bottom: 28, left: 8 };
  const innerW = width - padding.left - padding.right;
  const innerH = height - padding.top - padding.bottom;
  const maxRevenue = Math.max(1, ...data.map((d) => d.revenue));
  const stepX = data.length > 1 ? innerW / (data.length - 1) : 0;

  const points = data.map((d, i) => ({
    x: padding.left + i * stepX,
    y: padding.top + innerH - (d.revenue / maxRevenue) * innerH,
    ...d,
  }));

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${padding.top + innerH} L ${points[0].x.toFixed(1)} ${padding.top + innerH} Z`;

  const formatMonth = (m) => {
    const [y, mo] = m.split('-');
    return new Date(Number(y), Number(mo) - 1).toLocaleDateString([], { month: 'short' });
  };

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="trend-svg" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent-cyan)" stopOpacity="0.35" />
          <stop offset="100%" stopColor="var(--accent-cyan)" stopOpacity="0" />
        </linearGradient>
      </defs>

      {[0.25, 0.5, 0.75, 1].map((f, i) => (
        <line key={i} x1={padding.left} x2={width - padding.right}
          y1={padding.top + innerH * (1 - f)} y2={padding.top + innerH * (1 - f)}
          className="trend-gridline" />
      ))}

      <path d={areaPath} fill="url(#revenueFill)" stroke="none" />
      <path d={linePath} fill="none" stroke="var(--accent-cyan)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

      {points.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r="3.5" fill="var(--bg-panel)" stroke="var(--accent-cyan)" strokeWidth="2" />
          <circle cx={p.x} cy={p.y} r="9" fill="transparent">
            <title>{`${formatMonth(p.month)}: ${formatMoney(p.revenue)} · ${p.order_count} orders`}</title>
          </circle>
          <text x={p.x} y={height - 6} textAnchor="middle" className="trend-x-label">{formatMonth(p.month)}</text>
        </g>
      ))}
    </svg>
  );
};
const startLocalRecording = () => {
  // Replicate your startEcomRecording logic here
  setLocalIsRecording(true);
};

const handleLocalMicCancel = () => {
  setLocalIsRecording(false);
  setLocalIsPaused(false);
  setLocalTranscribing(false);
};

const handleLocalMicPauseToggle = () => {
  setLocalIsPaused(!localIsPaused);
};

const handleLocalMicConfirm = () => {
  setLocalIsRecording(false);
  setLocalIsPaused(false);
  setLocalTranscribing(true);
  // Replicate your transcription finalize logic here
};

const handleLocalFeedback = async (id, type) => {
  // Replicate your handleEcomFeedback logic here, 
  // ensuring the axios call points to your /local/ endpoint
};
const TopProductsBars = ({ products }) => {
  if (!products || products.length === 0) return <p className="empty-text">No product sales yet.</p>;
  const maxRevenue = Math.max(...products.map((p) => p.revenue));
  return (
    <div className="hbar-list">
      {products.map((p, i) => (
        <div className="hbar-row" key={i}>
          <span className="hbar-label" title={p.name}>{p.name}</span>
          <div className="hbar-track">
            <div className="hbar-fill" style={{ width: `${Math.max(4, (p.revenue / maxRevenue) * 100)}%` }}></div>
          </div>
          <span className="hbar-value">{formatMoney(p.revenue)}</span>
        </div>
      ))}
    </div>
  );
};

function App() {
  const [theme, setTheme] = useState(() => localStorage.getItem('theme') || 'dark');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [adminSection, setAdminSection] = useState('content'); // Dashboard tabs: 'content' | 'database' | 'sqllog' | 'trends'

  const [isLogin, setIsLogin] = useState(true);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [showOtpStep, setShowOtpStep] = useState(false);
  const [pendingSignupEmail, setPendingSignupEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resetToken, setResetToken] = useState(new URLSearchParams(window.location.search).get('token') || '');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [token, setToken] = useState(localStorage.getItem('token') || '');
  const [userEmail, setUserEmail] = useState('');

  const [statusMsg, setStatusMsg] = useState('');
  const [copiedMessageId, setCopiedMessageId] = useState(null); // shows a checkmark briefly after copying a message
  const [query, setQuery] = useState('');
  const [engine, setEngine] = useState('local');
  const [ecomEngine, setEcomEngine] = useState('local');
  const [localEngine, setLocalEngine] = useState('local');
  const [chatHistory, setChatHistory] = useState([]);
  const [loading, setLoading] = useState(false);
  const [chatError, setChatError] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [transcribing, setTranscribing] = useState(false);

  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);


  const [chatMode, setChatMode] = useState(null); // null = picker screen, else 'policy' | 'ecommerce' | 'local'

  // Separate state for the e-commerce agent — it's a different backend
  // flow (no streaming, returns SQL + a results table), so it can't share
  // the policy chat's state.
  const [ecomQuery, setEcomQuery] = useState('');
  const [ecomIsRecording, setEcomIsRecording] = useState(false);
  const [ecomIsPaused, setEcomIsPaused] = useState(false);
  const [ecomTranscribing, setEcomTranscribing] = useState(false);
  const [ecomChatHistory, setEcomChatHistory] = useState([]);
  const [ecomLoading, setEcomLoading] = useState(false);
  const [ecomError, setEcomError] = useState('');
  const [ecomConversations, setEcomConversations] = useState([]);
  const [ecomActiveConversationId, setEcomActiveConversationId] = useState(null);
  const [expandedSql, setExpandedSql] = useState({}); // { messageId: true/false }

  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [showSearchResults, setShowSearchResults] = useState(false);

  const [ecomSearchTerm, setEcomSearchTerm] = useState('');
  const [ecomSearchResults, setEcomSearchResults] = useState([]);
  const [showEcomSearchResults, setShowEcomSearchResults] = useState(false);
  const ecomSearchBoxRef = useRef(null);

  const [view, setView] = useState('chat'); // 'chat' | 'analytics' | 'sessions'
  const [isAdmin, setIsAdmin] = useState(false);
  const [pendingUsers, setPendingUsers] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [auditLog, setAuditLog] = useState([]);
  const [auditSearchTerm, setAuditSearchTerm] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('all');
  const [adminLoading, setAdminLoading] = useState(false);
  const [stats, setStats] = useState(null);
  const [dailyStats, setDailyStats] = useState([]);
  const [dbTables, setDbTables] = useState([]);
  const [activeDbTable, setActiveDbTable] = useState('categories');
  const [dbRows, setDbRows] = useState([]);
  const [dbTotal, setDbTotal] = useState(0);
  const [dbPage, setDbPage] = useState(1);
  const dbPageSize = 25;
  const [dbTotalPages, setDbTotalPages] = useState(1);
  const [dbSearch, setDbSearch] = useState('');
  const [dbSortBy, setDbSortBy] = useState('id');
  const [dbSortDir, setDbSortDir] = useState('asc');
  const [dbLoading, setDbLoading] = useState(false);

  const [ecomQueryLog, setEcomQueryLog] = useState([]);
  const [ecomQueryLogFilter, setEcomQueryLogFilter] = useState('all'); // 'all' | 'success' | 'rejected' | 'error'
  const [expandedQueryLog, setExpandedQueryLog] = useState({}); // { logId: true/false }
  const [salesTrends, setSalesTrends] = useState(null); // { monthly, top_products, new_customers }
  const [trendsSummary, setTrendsSummary] = useState(null);
  const [trendsLoading, setTrendsLoading] = useState(false);
  const [sessions, setSessions] = useState([]);

  // Admin-only, read-only viewer for another user's conversations/messages.
  const [adminViewUser, setAdminViewUser] = useState(null); // { id, email }
  const [adminUserConvos, setAdminUserConvos] = useState([]);
  const [adminUserConvoId, setAdminUserConvoId] = useState(null);
  const [adminUserMessages, setAdminUserMessages] = useState([]);
  const [adminConvosLoading, setAdminConvosLoading] = useState(false);

  const [publicStats, setPublicStats] = useState(null);

  const [uploadFile, setUploadFile] = useState(null);
  const [uploadDragActive, setUploadDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  // E-commerce bulk Excel import (Database tab) — mirrors the policy PDF
  // uploader's state shape above, but posts to a different, destructive
  // endpoint (deletes + replaces table data) so it's kept separate.
  const [excelFile, setExcelFile] = useState(null);
  const [excelDragActive, setExcelDragActive] = useState(false);
  const [excelUploading, setExcelUploading] = useState(false);
  const [excelImportMode, setExcelImportMode] = useState('replace'); // 'replace' | 'append'
  const excelFileInputRef = useRef(null);
  const [policyDocuments, setPolicyDocuments] = useState([]);
  const [docSortKey, setDocSortKey] = useState('uploaded_at');
  const [docSortDir, setDocSortDir] = useState('desc');
  const [docSearchTerm, setDocSearchTerm] = useState('');

  const googleBtnWrapRef = useRef(null);
  const [googleBtnWidth, setGoogleBtnWidth] = useState(360);
  const messagesEndRef = useRef(null);
  const ecomMessagesEndRef = useRef(null);
  const abortControllerRef = useRef(null);
  const ecomAbortControllerRef = useRef(null);
  const searchBoxRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const micCancelledRef = useRef(false);
  const ecomMediaRecorderRef = useRef(null);
  const ecomAudioChunksRef = useRef([]);
  const ecomMicCancelledRef = useRef(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
  }, [theme]);

  useEffect(() => {
    if (!googleBtnWrapRef.current) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) setGoogleBtnWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(googleBtnWrapRef.current);
    return () => observer.disconnect();
  }, [])

  useEffect(() => {
    const savedToken = localStorage.getItem('token');
    if (savedToken) {

      setToken(savedToken);
      checkAdminStatus(savedToken);
      loadConversations(savedToken);
      if (inputRef.current) {
        inputRef.current.focus();
      }
    }
  }, []);

  useEffect(() => {
    if (!token) {
      axios
        .get(`${API_BASE}/stats/public`)
        .then((response) => setPublicStats(response.data))
        .catch(() => setPublicStats(null));
    }
  }, [token]);

  const authHeader = (t = token) => ({ headers: { Authorization: `Bearer ${t}` } });

  const checkAdminStatus = async (userToken) => {
    try {
      const response = await axios.get(`${API_BASE}/me`, authHeader(userToken));
      setIsAdmin(response.data.is_admin);
      setUserEmail(response.data.email || '');
      return response.data.is_admin;
    } catch (error) {
      console.error('Failed to check admin status', error);
      return false;
    }
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, view]);

  useEffect(() => {
    ecomMessagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [ecomChatHistory]);
  const loadLocalConversations = async () => {
    try {
      const response = await axios.get(`${API_BASE}/ecommerce/local/conversations`, authHeader());
      setLocalConversations(response.data);
    } catch (error) {
      console.error('Failed to load local database conversations', error);
    }
  };

  const fetchLocalMessages = async (conversationId) => {
    try {
      const response = await axios.get(`${API_BASE}/ecommerce/local/history`, {
        ...authHeader(),
        params: { conversation_id: conversationId },
      });
      setLocalChatHistory(response.data);
    } catch (error) {
      console.error('Failed to load local conversation history', error);
      notifyError('Could not load that conversation', error.response?.data?.detail || 'Please try again.');
    }
  };

  const handleSelectLocalConversation = (id) => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
    setLocalActiveConversationId(id);
    setLocalError('');
    fetchLocalMessages(id);
  };
  const inputRef = useRef(null);

  const handleNewLocalConversation = () => {
    setLocalActiveConversationId(null);
    setLocalChatHistory([]);
    setLocalError('');
    if (inputRef.current) {
      inputRef.current.focus();
    }
    if (inputRef2.current) {
      inputRef2.current.focus();
    }
  };


  const handleDeleteLocalConversation = async (id) => {
    const target = localConversations.find((c) => c.id === id);
    const confirmed = await confirmDialog(
      'Delete this analysis?',
      target?.title ? `"${target.title}" can't be recovered after this.` : "This can't be undone.",
      'Delete'
    );
    if (!confirmed) return;
    try {
      await axios.delete(`${API_BASE}/ecommerce/local/conversations/${id}`, authHeader());
      if (localActiveConversationId === id) {
        setLocalActiveConversationId(null);
        setLocalChatHistory([]);
      }
      loadLocalConversations();
      notifySuccess('Analysis deleted', target?.title || '');
    } catch (error) {
      console.error('Failed to delete local conversation', error);
      notifyError('Could not delete conversation', error.response?.data?.detail || '');
    }
  };

  const handleRenameLocalConversation = async (id, currentTitle) => {
    const newTitle = window.prompt('Rename analysis', currentTitle);
    if (!newTitle || !newTitle.trim()) return;
    try {
      await axios.patch(`${API_BASE}/ecommerce/local/conversations/${id}`, { title: newTitle.trim() }, authHeader());
      loadLocalConversations();
    } catch (error) {
      console.error('Failed to rename local conversation', error);
    }
  };

  const handleLocalSearch = async (term) => {
    setLocalSearchTerm(term);
    if (!term.trim()) {
      setLocalSearchResults([]);
      setShowLocalSearchResults(false);
      return;
    }
    try {
      const response = await axios.get(`${API_BASE}/ecommerce/local/history/search`, {
        ...authHeader(),
        params: { q: term },
      });
      setLocalSearchResults(response.data);
      setShowLocalSearchResults(true);
    } catch (error) {
      console.error('Local search failed', error);
      notifyError('Search failed', error.response?.data?.detail || 'Please try again.');
    }
  };

  const clearLocalSearch = () => {
    setLocalSearchTerm('');
    setLocalSearchResults([]);
    setShowLocalSearchResults(false);
  };

  const jumpToLocalSearchResult = (result) => {
    setShowLocalSearchResults(false);
    setLocalSearchTerm('');
    if (result.conversation_id) {
      handleSelectLocalConversation(result.conversation_id);
    }
  };

  // Only fetch the e-commerce conversation list the first time the user
  // actually switches to that tab, instead of on every login.
  useEffect(() => {
    if (token && chatMode === 'ecommerce') {
      if (inputRef.current) {
        inputRef.current.focus();
      }
      loadEcomConversations();
    }
  }, [chatMode, token]);

  useEffect(() => {
    if (token && chatMode === 'local') {
      if (inputRef.current) {
        inputRef.current.focus();
      }
      loadLocalConversations();
    }
  }, [chatMode, token]);
  // Close the search results panel on an outside click or Escape — otherwise
  // it can stay stuck open (e.g. after the input is cleared some way other
  // than typing, or after selecting a conversation) with a stale "No matches
  // found" message showing.
  useEffect(() => {
    if (!showSearchResults) return;
    const handleClickOutside = (e) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
        setShowSearchResults(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setShowSearchResults(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showSearchResults]);

  useEffect(() => {
    if (!showEcomSearchResults) return;
    const handleClickOutside = (e) => {
      if (ecomSearchBoxRef.current && !ecomSearchBoxRef.current.contains(e.target)) {
        setShowEcomSearchResults(false);
        setDbTables([]);
        setActiveDbTable('categories');
        setDbRows([]);
        setDbTotal(0);
        setDbPage(1);
        setDbSearch('');
        setDbSortBy('id');
        setDbSortDir('asc');
      };
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') setShowEcomSearchResults(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showEcomSearchResults]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  /* ================= Theme ================= */

  const toggleTheme = () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'));

  /* ================= Conversations ================= */

  const loadConversations = async (userToken = token) => {
    try {
      const response = await axios.get(`${API_BASE}/conversations`, authHeader(userToken));
      setConversations(response.data);
      if (inputRef.current) {
        inputRef.current.focus();
      }
    } catch (error) {
      console.error('Failed to load conversations', error);
    }
  };

  const fetchMessages = async (conversationId) => {
    try {
      const response = await axios.get(`${API_BASE}/history`, {
        ...authHeader(),
        params: { conversation_id: conversationId },
      });
      setChatHistory(response.data);
    } catch (error) {
      console.error('Failed to load conversation history', error);
      notifyError('Could not load that conversation', error.response?.data?.detail || 'Please try again.');
    }
  };

  const handleSelectConversation = (id) => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
    setActiveConversationId(id);
    setChatError('');
    setShowSearchResults(false);
    fetchMessages(id);
  };

  const handleNewConversation = () => {
    setActiveConversationId(null);
    setChatHistory([]);
    setChatError('');
    setShowSearchResults(false);
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  const handleRenameConversation = async (id, currentTitle) => {
    const newTitle = window.prompt('Rename conversation', currentTitle);
    if (!newTitle || !newTitle.trim()) return;
    try {
      await axios.patch(`${API_BASE}/conversations/${id}`, { title: newTitle.trim() }, authHeader());
      loadConversations();
      if (inputRef.current) {
        inputRef.current.focus();
      }
    } catch (error) {
      console.error('Failed to rename conversation', error);
    }
  };

  const handleDeleteConversation = async (id) => {
    const target = conversations.find((c) => c.id === id);
    const confirmed = await confirmDialog(
      'Delete this conversation?',
      target?.title ? `"${target.title}" can't be recovered after this.` : "This can't be undone.",
      'Delete'
    );
    if (!confirmed) return;
    try {
      await axios.delete(`${API_BASE}/conversations/${id}`, authHeader());
      if (activeConversationId === id) {
        setActiveConversationId(null);
        setChatHistory([]);
      }
      loadConversations();
      if (inputRef.current) {
        inputRef.current.focus();
      }
      notifySuccess('Conversation deleted', target?.title || '');
    } catch (error) {
      console.error('Failed to delete conversation', error);
      notifyError('Could not delete conversation', error.response?.data?.detail || '');
    }
  };

  /* ================= Search ================= */

  const handleSearch = async (term) => {
    setSearchTerm(term);
    if (!term.trim()) {
      setSearchResults([]);
      setShowSearchResults(false);
      return;
    }
    try {
      const response = await axios.get(`${API_BASE}/history/search`, {
        ...authHeader(),
        params: { q: term },
      });
      setSearchResults(response.data);
      setShowSearchResults(true);
    } catch (error) {
      console.error('Search failed', error);
      notifyError('Search failed', error.response?.data?.detail || 'Please try again.');
    }
  };

  const clearSearch = () => {
    setSearchTerm('');
    setSearchResults([]);
    setShowSearchResults(false);
  };

  const jumpToSearchResult = (result) => {
    setShowSearchResults(false);
    setSearchTerm('');
    if (result.conversation_id) {
      handleSelectConversation(result.conversation_id);
    }
  };

  /* ================= Feedback ================= */

  const handleFeedback = async (messageId, type) => {
    const current = chatHistory.find((m) => m.id === messageId);
    const nextValue = current && current.feedback === type ? null : type;

    setChatHistory((prev) => prev.map((m) => (m.id === messageId ? { ...m, feedback: nextValue } : m)));

    try {
      await axios.post(`${API_BASE}/feedback`, { message_id: messageId, feedback: nextValue }, authHeader());
    } catch (error) {
      console.error('Failed to save feedback', error);
    }
  };

  const handleCopy = (text, key) => {
    navigator.clipboard.writeText(text);
    if (key !== undefined) {
      setCopiedMessageId(key);
      setTimeout(() => setCopiedMessageId((cur) => (cur === key ? null : cur)), 1500);
    }
    notifyToast.fire({ icon: 'success', title: 'Copied to clipboard', timer: 1400 });
  };

  // E-commerce chat has no feedback column/endpoint on the backend yet
  // (unlike the policy chatbot's /feedback route + ChatHistory.feedback
  // column), so this toggles local state only — it won't survive a page
  // reload or show up in any log/analytics view.
  const handleEcomFeedback = (key, type) => {
    setEcomChatHistory((prev) =>
      prev.map((m, i) => {
        const k = m.id ?? i;
        if (k !== key) return m;
        const nextValue = m.feedback === type ? null : type;
        return { ...m, feedback: nextValue };
      })
    );
  };
  const handleLocalFeedback = (key, type) => {
    setLocalChatHistory((prev) =>
      prev.map((m, i) => {
        const k = m.id ?? i;
        if (k !== key) return m;
        const nextValue = m.feedback === type ? null : type;
        return { ...m, feedback: nextValue };
      })
    );
  };



  /* ================= Auth ================= */

  const toggleAuthMode = () => {
    setIsLogin(!isLogin);
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setEmailError('');
    setPasswordError('');
    setStatusMsg('');
    setShowForgotPassword(false);
    setShowOtpStep(false);
    setOtpCode('');
    setOtpError('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const [adminStatus, setAdminStatus] = useState(false);
  const handleAuth = async (e) => {
    e.preventDefault();
    setStatusMsg('');

    const emailErr = validateEmail(email);
    setEmailError(emailErr);
    let passwordErr = '';
    if (!isLogin) {
      passwordErr = validatePassword(password);
      setPasswordError(passwordErr);
    }

    if (emailErr || passwordErr) return;

    if (!isLogin && password !== confirmPassword) {
      setStatusMsg('Passwords do not match.');
      return;
    }

    const endpoint = isLogin ? `${API_BASE}/login` : `${API_BASE}/signup`;
    setAuthLoading(true);

    try {
      const response = await axios.post(endpoint, { email, password });

      if (isLogin) {
        if (inputRef.current) {
          inputRef.current.focus();
        }
        const fetchedToken = response.data.access_token;
        setToken(fetchedToken);
        localStorage.setItem('token', fetchedToken);
        const loggedInAsAdmin = await checkAdminStatus(fetchedToken);
        setAdminStatus(loggedInAsAdmin);
        loadConversations(fetchedToken);

        if (loggedInAsAdmin) {
          notifyToast.fire({ icon: 'success', title: 'Admin login successful', text: email, iconColor: '#818cf8' });
        } else {
          notifySuccess('Logged in successfully', email);
        }
        setEmail('');
        setPassword('');
      } else {
        setPendingSignupEmail(email);
        setShowOtpStep(true);
        setOtpCode('');
        setOtpError('');
        notifyInfo('Verification code sent', `Check ${email} for a 6-digit code`);
        setPassword('');
        setConfirmPassword('');
      }
    } catch (error) {
      const detail = error.response?.data?.detail || 'An error occurred during authentication.';
      setStatusMsg(detail);
      notifyError(isLogin ? 'Login failed' : 'Sign up failed', detail);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setOtpError('');
    const cleaned = otpCode.trim();
    if (cleaned.length !== 6) {
      setOtpError('Enter the 6-digit code from your email.');
      return;
    }
    setOtpLoading(true);
    try {
      const response = await axios.post(`${API_BASE}/signup/verify-otp`, {
        email: pendingSignupEmail,
        otp: cleaned,
      });
      notifySuccess('Email verified', 'Pending admin approval before you can log in');
      setStatusMsg(response.data.message);
      setShowOtpStep(false);
      setIsLogin(true);
      setOtpCode('');
      setEmail('');
      setPendingSignupEmail('');
    } catch (error) {
      setOtpError(error.response?.data?.detail || 'That code is invalid or has expired.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (resendCooldown > 0) return;
    try {
      const response = await axios.post(`${API_BASE}/signup/resend-otp`, { email: pendingSignupEmail });
      notifyInfo('Code resent', response.data.message || `Check ${pendingSignupEmail}`);
      setResendCooldown(30);
    } catch (error) {
      notifyError('Could not resend code', error.response?.data?.detail || '');
    }
  };

  const handleForgotPasswordRequest = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    const emailErr = validateEmail(email);
    if (emailErr) {
      setEmailError(emailErr);
      return;
    }
    setAuthLoading(true);
    try {
      const response = await axios.post(`${API_BASE}/password-reset/request`, { email });
      setStatusMsg(response.data.message);
    } catch (error) {
      setStatusMsg(error.response?.data?.detail || 'Something went wrong. Please try again.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleResetPasswordConfirm = async (e) => {
    e.preventDefault();
    setStatusMsg('');
    const passwordErr = validatePassword(password);
    setPasswordError(passwordErr);
    if (passwordErr) return;
    if (password !== confirmPassword) {
      setStatusMsg('Passwords do not match.');
      return;
    }
    setAuthLoading(true);
    try {
      const response = await axios.post(`${API_BASE}/password-reset/confirm`, {
        token: resetToken,
        new_password: password,
      });
      setStatusMsg(response.data.message);
      setResetToken('');
      window.history.replaceState({}, '', window.location.pathname);
      setPassword('');
      setConfirmPassword('');
    } catch (error) {
      setStatusMsg(error.response?.data?.detail || 'That reset link is invalid or expired.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    setToken('');
    setChatHistory([]);
    setConversations([]);
    setActiveConversationId(null);
    setStatusMsg('');
    setIsAdmin(false);
    setView('chat');
    setUserEmail('');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setAdminViewUser(null);
    setAdminUserConvos([]);
    setAdminUserConvoId(null);
    setAdminUserMessages([]);
    setChatMode(null);
    setEcomQuery('');
    setEcomChatHistory([]);
    setEcomConversations([]);
    setEcomActiveConversationId(null);
    setEcomError('');
    setEcomSearchTerm('');
    setEcomSearchResults([]);
    setShowEcomSearchResults(false);
    setAdminStatus(false);
  };
  /* ================= Admin ================= */

  const fetchPendingUsers = async () => {
    try {
      const response = await axios.get(`${API_BASE}/admin/users/pending`, authHeader());
      setPendingUsers(response.data);
    } catch (error) {
      console.error('Failed to fetch pending users', error);
    }
  };

  const fetchAllUsers = async () => {
    try {
      const response = await axios.get(`${API_BASE}/admin/users`, authHeader());
      setAllUsers(response.data);
    } catch (error) {
      console.error('Failed to fetch users', error);
    }
  };

  const fetchStats = async () => {
    try {
      const response = await axios.get(`${API_BASE}/admin/stats`, authHeader());
      setStats(response.data);
    } catch (error) {
      console.error('Failed to fetch stats', error);
    }
  };

  const fetchDailyStats = async () => {
    try {
      const response = await axios.get(`${API_BASE}/admin/stats/daily`, authHeader());
      setDailyStats(response.data);
    } catch (error) {
      console.error('Failed to fetch daily stats', error);
    }
  };

  const fetchAuditLog = async () => {
    try {
      const response = await axios.get(`${API_BASE}/admin/audit-log`, authHeader());
      setAuditLog(response.data);
    } catch (error) {
      console.error('Failed to fetch audit log', error);
    }
  };

  const fetchPolicyDocuments = async () => {
    try {
      const response = await axios.get(`${API_BASE}/admin/policy-documents`, authHeader());
      setPolicyDocuments(response.data);
    } catch (error) {
      console.error('Failed to fetch policy documents', error);
    }
  };

  const handleDeletePolicyDocument = async (docId, filename) => {
    const confirmed = await confirmDialog(
      `Remove ${filename}?`,
      "The assistant will no longer be able to cite this document. This can't be undone.",
      'Delete'
    );
    if (!confirmed) return;
    try {
      await axios.delete(`${API_BASE}/admin/policy-documents/${docId}`, authHeader());
      setPolicyDocuments((prev) => prev.filter((d) => d.id !== docId));
      notifySuccess('Document removed', filename);
    } catch (error) {
      console.error('Failed to delete policy document', error);
      notifyError('Could not remove document', error.response?.data?.detail || '');
    }
  };

  const handleDocSort = (key) => {
    if (docSortKey === key) {
      setDocSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setDocSortKey(key);
      // Text columns read naturally starting A→Z; numeric/date columns
      // read naturally starting with the largest/most-recent first.
      setDocSortDir(key === 'filename' ? 'asc' : 'desc');
    }
  };

  const filteredPolicyDocuments = docSearchTerm.trim()
    ? policyDocuments.filter((d) =>
      d.filename.toLowerCase().includes(docSearchTerm.trim().toLowerCase())
    )
    : policyDocuments;

  const sortedPolicyDocuments = [...filteredPolicyDocuments].sort((a, b) => {
    let av = a[docSortKey];
    let bv = b[docSortKey];
    if (docSortKey === 'filename') {
      av = (av || '').toLowerCase();
      bv = (bv || '').toLowerCase();
    } else if (docSortKey === 'uploaded_at') {
      av = av ? new Date(av).getTime() : 0;
      bv = bv ? new Date(bv).getTime() : 0;
    } else {
      av = av || 0;
      bv = bv || 0;
    }
    if (av < bv) return docSortDir === 'asc' ? -1 : 1;
    if (av > bv) return docSortDir === 'asc' ? 1 : -1;
    return 0;
  });

  const fetchSalesTrends = async () => {
    try {
      const response = await axios.get(`${API_BASE}/ecommerce/admin/trends`, authHeader());
      setSalesTrends(response.data);
    } catch (error) {
      console.error('Failed to fetch sales trends', error);
    }
  };

  const fetchTrendsSummary = async () => {
    try {
      const response = await axios.get(`${API_BASE}/ecommerce/trends/summary`, authHeader());
      setTrendsSummary(response.data);
    } catch (error) {
      console.error('Failed to fetch trends summary', error);
      notifyError('Could not load sales trends', error.response?.data?.detail || '');
    }
  };

  const openSalesTrends = async () => {
    setView('salestrends');
    setTrendsLoading(true);
    if (isAdmin) {
      await fetchSalesTrends();
    } else {
      await fetchTrendsSummary();
    }
    setTrendsLoading(false);
  };

  const fetchEcomQueryLog = async (statusFilter = ecomQueryLogFilter) => {
    try {
      const params = statusFilter && statusFilter !== 'all' ? { status: statusFilter } : {};
      const response = await axios.get(`${API_BASE}/ecommerce/admin/query-log`, { ...authHeader(), params });
      setEcomQueryLog(response.data);
    } catch (error) {
      console.error('Failed to fetch ecommerce query log', error);
    }
  };

  const handleQueryLogFilterChange = (value) => {
    setEcomQueryLogFilter(value);
    fetchEcomQueryLog(value);
  };


  const fetchDbTables = async () => {
    try {
      const response = await axios.get(`${API_BASE}/ecommerce/admin/tables`, authHeader());
      setDbTables(response.data);
    } catch (error) {
      console.error('Failed to fetch database tables', error);
    }
  };

  const fetchDbRows = async (
    table = activeDbTable,
    page = dbPage,
    search = dbSearch,
    sortBy = dbSortBy,
    sortDir = dbSortDir
  ) => {
    setDbLoading(true);
    try {
      const response = await axios.get(`${API_BASE}/ecommerce/admin/tables/${table}`, {
        ...authHeader(),
        params: { page, page_size: dbPageSize, q: search || undefined, sort_by: sortBy, sort_dir: sortDir },
      });
      setDbRows(response.data.rows);
      setDbTotal(response.data.total);
      setDbTotalPages(response.data.total_pages);
    } catch (error) {
      console.error('Failed to fetch table rows', error);
      notifyError('Could not load table data', error.response?.data?.detail || '');
    } finally {
      setDbLoading(false);
    }
  };

  const openDatabaseTab = async () => {
    if (dbTables.length === 0) {
      await fetchDbTables();
    }
    setDbPage(1);
    fetchDbRows(activeDbTable, 1, dbSearch, dbSortBy, dbSortDir);
  };

  const handleSelectDbTable = (tableKey) => {
    setActiveDbTable(tableKey);
    setDbPage(1);
    setDbSearch('');
    setDbSortBy('id');
    setDbSortDir('asc');
    fetchDbRows(tableKey, 1, '', 'id', 'asc');
  };

  const handleDbSearchSubmit = () => {
    setDbPage(1);
    fetchDbRows(activeDbTable, 1, dbSearch, dbSortBy, dbSortDir);
  };

  const clearDbSearch = () => {
    setDbSearch('');
    setDbPage(1);
    fetchDbRows(activeDbTable, 1, '', dbSortBy, dbSortDir);
  };

  const handleDbSort = (col) => {
    const newDir = dbSortBy === col && dbSortDir === 'asc' ? 'desc' : 'asc';
    setDbSortBy(col);
    setDbSortDir(newDir);
    fetchDbRows(activeDbTable, dbPage, dbSearch, col, newDir);
  };

  const handleDbPageChange = (newPage) => {
    if (newPage < 1 || newPage > dbTotalPages) return;
    setDbPage(newPage);
    fetchDbRows(activeDbTable, newPage, dbSearch, dbSortBy, dbSortDir);
  };

  const openDbRowForm = async (mode, row = null) => {
    const cfg = dbTables.find((t) => t.key === activeDbTable);
    if (!cfg) return;

    const fieldsHtml = cfg.editable
      .map((col) => {
        const val = row ? row[col] ?? '' : '';
        const label = col.replace(/_/g, ' ');
        const safeVal = String(val).replace(/"/g, '&quot;');
        return `
          <div style="text-align:left; margin-bottom:10px;">
            <label style="display:block; font-size:0.72rem; font-weight:600; text-transform:uppercase; letter-spacing:0.04em; color:var(--text-muted); margin-bottom:4px;">${label}</label>
            <input id="dbfield-${col}" class="swal2-input" style="margin:0; width:100%;" value="${safeVal}" />
          </div>
        `;
      })
      .join('');

    const singularLabel = cfg.label.endsWith('s') ? cfg.label.slice(0, -1) : cfg.label;

    const { value: formValues } = await Swal.fire({
      title: mode === 'add' ? `Add ${singularLabel}` : `Edit row #${row.id}`,
      html: `<div>${fieldsHtml}</div>`,
      background: swalTheme.background,
      color: swalTheme.color,
      showCancelButton: true,
      confirmButtonText: mode === 'add' ? 'Add row' : 'Save changes',
      confirmButtonColor: '#38bdf8',
      focusConfirm: false,
      preConfirm: () => {
        const values = {};
        for (const col of cfg.editable) {
          values[col] = document.getElementById(`dbfield-${col}`).value.trim();
        }
        const missing = (cfg.required || []).filter((f) => !values[f]);
        if (missing.length > 0) {
          Swal.showValidationMessage(`Missing required field(s): ${missing.join(', ')}`);
          return false;
        }
        return values;
      },
    });

    if (!formValues) return;

    try {
      if (mode === 'add') {
        await axios.post(`${API_BASE}/ecommerce/admin/tables/${activeDbTable}`, { values: formValues }, authHeader());
        notifySuccess('Row added');
      } else {
        await axios.put(
          `${API_BASE}/ecommerce/admin/tables/${activeDbTable}/${row.id}`,
          { values: formValues },
          authHeader()
        );
        notifySuccess('Row updated');
      }
      fetchDbRows();
    } catch (error) {
      notifyError('Could not save row', error.response?.data?.detail || 'Check the values and try again.');
    }
  };

  const handleDeleteDbRow = async (row) => {
    const confirmed = await confirmDialog(
      'Delete this row?',
      `Row #${row.id} can't be recovered — and may fail if other rows still reference it.`,
      'Delete'
    );
    if (!confirmed) return;
    try {
      await axios.delete(`${API_BASE}/ecommerce/admin/tables/${activeDbTable}/${row.id}`, authHeader());
      notifySuccess('Row deleted');
      fetchDbRows();
    } catch (error) {
      notifyError('Could not delete row', error.response?.data?.detail || '');
    }
  };

  const openCustomerDetail = async (row) => {
    try {
      const response = await axios.get(
        `${API_BASE}/ecommerce/admin/tables/customers/${row.id}/detail`,
        authHeader()
      );
      const { customer, orders, reviews } = response.data;

      const ordersHtml = orders.length
        ? orders.map((o) => `
            <div style="margin-bottom:12px; padding:10px 12px; border:1px solid var(--border-subtle); border-radius:8px; text-align:left;">
              <div style="display:flex; justify-content:space-between; font-size:0.82rem; margin-bottom:6px;">
                <span><strong>Order #${o.id}</strong> · <span style="text-transform:capitalize;">${o.status}</span></span>
                <span style="color:var(--text-muted);">${o.order_date ? new Date(o.order_date).toLocaleDateString() : ''}</span>
              </div>
              ${o.items.length
            ? `<table style="width:100%; font-size:0.8rem; border-collapse:collapse;">
                    <thead><tr style="color:var(--text-muted); text-align:left;">
                      <th style="padding:3px 0;">Product</th><th>Qty</th><th>Unit price</th>
                    </tr></thead>
                    <tbody>
                      ${o.items.map((it) => `
                        <tr>
                          <td style="padding:3px 0;">${it.product_name}</td>
                          <td>${it.quantity}</td>
                          <td>${formatMoney(it.unit_price)}</td>
                        </tr>`).join('')}
                    </tbody>
                  </table>`
            : `<p style="color:var(--text-muted); font-size:0.8rem; margin:0;">No items on this order.</p>`}
            </div>
          `).join('')
        : `<p style="color:var(--text-muted); font-size:0.85rem;">No orders yet.</p>`;

      const reviewsHtml = reviews.length
        ? reviews.map((r) => `
            <div style="margin-bottom:10px; padding:10px 12px; border:1px solid var(--border-subtle); border-radius:8px; text-align:left;">
              <div style="display:flex; justify-content:space-between; font-size:0.82rem; margin-bottom:4px;">
                <span><strong>${r.product_name}</strong> · ${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
                <span style="color:var(--text-muted);">${r.created_at ? new Date(r.created_at).toLocaleDateString() : ''}</span>
              </div>
              ${r.text ? `<p style="font-size:0.82rem; color:var(--text-secondary); margin:0;">${r.text}</p>` : ''}
            </div>
          `).join('')
        : `<p style="color:var(--text-muted); font-size:0.85rem;">No reviews yet.</p>`;

      Swal.fire({
        title: customer.name,
        width: 640,
        background: swalTheme.background,
        color: swalTheme.color,
        confirmButtonColor: '#38bdf8',
        confirmButtonText: 'Close',
        html: `
          <div style="text-align:left; margin-bottom:16px; font-size:0.85rem; color:var(--text-secondary);">
            <div>${customer.email}</div>
            <div>${[customer.city, customer.country].filter(Boolean).join(', ') || '—'}</div>
            <div style="color:var(--text-muted);">Signed up ${customer.signup_date ? new Date(customer.signup_date).toLocaleDateString() : '—'}</div>
          </div>
          <h4 style="text-align:left; margin:0 0 8px; font-size:0.9rem;">Orders (${orders.length})</h4>
          <div style="max-height:220px; overflow-y:auto; margin-bottom:18px;">${ordersHtml}</div>
          <h4 style="text-align:left; margin:0 0 8px; font-size:0.9rem;">Reviews (${reviews.length})</h4>
          <div style="max-height:180px; overflow-y:auto;">${reviewsHtml}</div>
        `,
      });
    } catch (error) {
      console.error('Failed to load customer detail', error);
      notifyError('Could not load customer details', error.response?.data?.detail || '');
    }
  };

  const openProductDetail = async (row) => {
    try {
      const response = await axios.get(
        `${API_BASE}/ecommerce/admin/tables/products/${row.id}/detail`,
        authHeader()
      );
      const { product, total_orders, total_units_sold, total_customers, buyers, reviews } = response.data;

      const buyersHtml = buyers.length
        ? `<table style="width:100%; font-size:0.8rem; border-collapse:collapse;">
            <thead><tr style="color:var(--text-muted); text-align:left;">
              <th style="padding:3px 0;">Customer</th><th>Qty bought</th><th>Orders</th><th>Last order</th>
            </tr></thead>
            <tbody>
              ${buyers.map((b) => `
                <tr>
                  <td style="padding:5px 0;">
                    <div>${b.name}</div>
                    <div style="color:var(--text-muted); font-size:0.72rem;">${b.email}</div>
                  </td>
                  <td>${b.quantity}</td>
                  <td>${b.orders}</td>
                  <td style="color:var(--text-muted);">${b.last_order_date ? new Date(b.last_order_date).toLocaleDateString() : ''}</td>
                </tr>`).join('')}
            </tbody>
          </table>`
        : `<p style="color:var(--text-muted); font-size:0.85rem;">Nobody has bought this product yet.</p>`;

      const reviewsHtml = reviews.length
        ? reviews.map((r) => `
            <div style="margin-bottom:10px; padding:10px 12px; border:1px solid var(--border-subtle); border-radius:8px; text-align:left;">
              <div style="display:flex; justify-content:space-between; font-size:0.82rem; margin-bottom:4px;">
                <span><strong>${r.customer_name}</strong> · ${'★'.repeat(r.rating)}${'☆'.repeat(5 - r.rating)}</span>
                <span style="color:var(--text-muted);">${r.created_at ? new Date(r.created_at).toLocaleDateString() : ''}</span>
              </div>
              ${r.text ? `<p style="font-size:0.82rem; color:var(--text-secondary); margin:0;">${r.text}</p>` : ''}
            </div>
          `).join('')
        : `<p style="color:var(--text-muted); font-size:0.85rem;">No reviews yet.</p>`;

      Swal.fire({
        title: product.name,
        width: 640,
        background: swalTheme.background,
        color: swalTheme.color,
        confirmButtonColor: '#38bdf8',
        confirmButtonText: 'Close',
        html: `
          <div style="text-align:left; margin-bottom:16px; font-size:0.85rem; color:var(--text-secondary);">
            <div>${formatMoney(product.price)} · cost ${formatMoney(product.cost)} · ${product.stock_qty} in stock</div>
          </div>
          <div style="display:flex; gap:10px; margin-bottom:18px;">
            <div style="flex:1; text-align:center; padding:10px; border:1px solid var(--border-subtle); border-radius:8px;">
              <div style="font-family:var(--font-mono); font-size:1.2rem; font-weight:700;">${total_orders}</div>
              <div style="font-size:0.68rem; color:var(--text-muted); text-transform:uppercase;">Orders</div>
            </div>
            <div style="flex:1; text-align:center; padding:10px; border:1px solid var(--border-subtle); border-radius:8px;">
              <div style="font-family:var(--font-mono); font-size:1.2rem; font-weight:700;">${total_units_sold}</div>
              <div style="font-size:0.68rem; color:var(--text-muted); text-transform:uppercase;">Units sold</div>
            </div>
            <div style="flex:1; text-align:center; padding:10px; border:1px solid var(--border-subtle); border-radius:8px;">
              <div style="font-family:var(--font-mono); font-size:1.2rem; font-weight:700;">${total_customers}</div>
              <div style="font-size:0.68rem; color:var(--text-muted); text-transform:uppercase;">Customers</div>
            </div>
          </div>
          <h4 style="text-align:left; margin:0 0 8px; font-size:0.9rem;">Customers who bought this (${buyers.length})</h4>
          <div style="max-height:220px; overflow-y:auto; margin-bottom:18px;">${buyersHtml}</div>
          <h4 style="text-align:left; margin:0 0 8px; font-size:0.9rem;">Reviews (${reviews.length})</h4>
          <div style="max-height:180px; overflow-y:auto;">${reviewsHtml}</div>
        `,
      });
    } catch (error) {
      console.error('Failed to load product detail', error);
      notifyError('Could not load product details', error.response?.data?.detail || '');
    }
  };

  const toggleQueryLogExpand = (id) => {
    setExpandedQueryLog((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openAnalytics = async () => {
    setView('analytics');
    setAdminLoading(true);
    await Promise.all([fetchPendingUsers(), fetchStats(), fetchDailyStats()]);
    setAdminLoading(false);
  };

  const openAuditLog = async () => {
    setView('auditlog');
    setAdminLoading(true);
    await Promise.all([fetchPendingUsers(), fetchAllUsers(), fetchAuditLog()]);
    setAdminLoading(false);
  };

  const openDashboard = async () => {
    setView('dashboard');
    setAdminSection('content');
    setAdminLoading(true);
    await Promise.all([
      fetchEcomQueryLog(), fetchPolicyDocuments(),
      openDatabaseTab(),
    ]);
    setAdminLoading(false);
  };

  // Tabs no longer switch which section renders (everything renders at once,
  // top to bottom); they just jump-scroll to that section and update which
  // tab is highlighted as "active" while doing so.
  const scrollToAdminSection = (key) => {
    setAdminSection(key);
    const el = document.getElementById(`admin-section-${key}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openSessions = async () => {
    setView('sessions');
    try {
      const response = await axios.get(`${API_BASE}/sessions`, authHeader());
      setSessions(response.data);
    } catch (error) {
      console.error('Failed to fetch sessions', error);
    }
  };

  const handleRevokeSession = async (sessionId) => {
    const confirmed = await confirmDialog('Revoke this session?', 'That device will be signed out immediately.', 'Revoke');
    if (!confirmed) return;
    try {
      await axios.post(`${API_BASE}/sessions/${sessionId}/revoke`, {}, authHeader());
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      notifySuccess('Session revoked');
    } catch (error) {
      console.error('Failed to revoke session', error);
      notifyError('Could not revoke session', error.response?.data?.detail || '');
    }
  };

  const openUserChats = async (user) => {
    setAdminViewUser(user);
    setAdminUserConvos([]);
    setAdminUserMessages([]);
    setAdminUserConvoId(null);
    setView('user-chats');
    setAdminConvosLoading(true);
    try {
      const response = await axios.get(`${API_BASE}/admin/users/${user.id}/conversations`, authHeader());
      setAdminUserConvos(response.data);
    } catch (error) {
      console.error('Failed to fetch user conversations', error);
      notifyError('Could not load conversations', error.response?.data?.detail || '');
    } finally {
      setAdminConvosLoading(false);
    }
  };

  const selectAdminUserConvo = async (convoId) => {
    if (!adminViewUser) return;
    setAdminUserConvoId(convoId);
    try {
      const response = await axios.get(`${API_BASE}/admin/users/${adminViewUser.id}/history`, {
        ...authHeader(),
        params: { conversation_id: convoId },
      });
      setAdminUserMessages(response.data);
    } catch (error) {
      console.error('Failed to fetch user chat history', error);
      notifyError('Could not load chat history', error.response?.data?.detail || '');
    }
  };

  const handleUploadPolicyPdf = async () => {
    if (!uploadFile) return;
    if (!uploadFile.name.toLowerCase().endsWith('.pdf')) {
      notifyError('Only PDF files are allowed', uploadFile.name);
      return;
    }

    const formData = new FormData();
    formData.append('file', uploadFile);

    setUploading(true);
    try {
      const response = await axios.post(`${API_BASE}/upload-policy/`, formData, authHeader());
      notifySuccess('Policy document ingested', `${uploadFile.name} · ${response.data.chunks} chunks added`);
      setUploadFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      fetchPolicyDocuments();
    } catch (error) {
      console.error('Failed to upload policy PDF', error);
      notifyError('Upload failed', error.response?.data?.detail || 'Could not ingest that document.');
    } finally {
      setUploading(false);
    }
  };

  // Shared by both the file-picker <input> and drag-and-drop, so a bad file
  // type gets caught immediately on selection rather than only at upload time.
  const handleUploadFileSelected = (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      notifyError('Only PDF files are allowed', file.name);
      return;
    }
    setUploadFile(file);
  };

  const handleUploadDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (uploading) return;
    setUploadDragActive(true);
  };

  const handleUploadDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleUploadDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    // Only clear once the pointer has actually left the dropzone itself,
    // not just moved over a child element inside it (which also fires
    // dragleave and would otherwise cause the highlight to flicker).
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setUploadDragActive(false);
  };

  const handleUploadDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setUploadDragActive(false);
    if (uploading) return;
    const file = e.dataTransfer.files?.[0];
    handleUploadFileSelected(file);
  };

  // Same drag/drop pattern as the policy PDF uploader above, but for the
  // e-commerce Excel import (destructive — replaces table data on submit).
  const handleExcelFileSelected = (file) => {
    if (!file) return;
    if (!/\.(xlsx|xlsm)$/i.test(file.name)) {
      notifyError('Only .xlsx/.xlsm files are allowed', file.name);
      return;
    }
    setExcelFile(file);
  };

  const handleExcelDragEnter = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (excelUploading) return;
    setExcelDragActive(true);
  };

  const handleExcelDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };

  const handleExcelDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setExcelDragActive(false);
  };

  const handleExcelDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setExcelDragActive(false);
    if (excelUploading) return;
    const file = e.dataTransfer.files?.[0];
    handleExcelFileSelected(file);
  };

  const handleImportExcel = async () => {
    if (!excelFile) return;

    const isAppend = excelImportMode === 'append';
    const confirmed = await confirmDialog(
      isAppend ? 'Add rows from this file?' : 'Replace e-commerce data?',
      isAppend
        ? "New rows from each sheet in this workbook will be inserted alongside the existing data — nothing gets deleted."
        : "For every sheet in this workbook, its table's existing rows are deleted and replaced with the sheet's contents. This cannot be undone.",
      isAppend ? 'Yes, add rows' : 'Yes, replace data'
    );
    if (!confirmed) return;

    const formData = new FormData();
    formData.append('file', excelFile);
    formData.append('mode', excelImportMode);

    setExcelUploading(true);
    try {
      const response = await axios.post(`${API_BASE}/ecommerce/admin/import-excel`, formData, authHeader());
      const summary = response.data.tables_imported || {};
      const summaryText = Object.entries(summary).map(([t, n]) => `${t}: ${n}`).join(' · ');
      notifySuccess(
        isAppend ? 'Rows added' : 'Import complete',
        summaryText || (isAppend ? 'New rows added and cache refreshed.' : 'Data replaced and cache refreshed.')
      );
      setExcelFile(null);
      if (excelFileInputRef.current) excelFileInputRef.current.value = '';
      // Dashboard is one continuous scrollable page now, so the Database
      // and Sales Trends sections are always visible — refresh both
      // immediately instead of waiting for the next manual reload.
      fetchDbRows();
      fetchSalesTrends();
    } catch (error) {
      console.error('Failed to import e-commerce Excel file', error);
      notifyError('Import failed', error.response?.data?.detail || 'Could not import that file.');
    } finally {
      setExcelUploading(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      const response = await axios.get(`${API_BASE}/admin/stats/export`, { ...authHeader(), responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'chat_analytics_export.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      console.error('Failed to export CSV', error);
    }
  };

  const handleApprove = async (userId, targetEmail) => {
    try {
      await axios.post(`${API_BASE}/admin/users/${userId}/approve`, {}, authHeader());
      fetchPendingUsers();
      fetchAllUsers();
      fetchStats();
      fetchAuditLog();
      notifySuccess('User approved', targetEmail || '');
    } catch (error) {
      console.error('Failed to approve user', error);
      notifyError('Could not approve user', error.response?.data?.detail || '');
    }
  };

  const handleReject = async (userId, targetEmail) => {
    const confirmed = await confirmDialog('Reject this signup request?', targetEmail || '', 'Reject');
    if (!confirmed) return;
    try {
      await axios.post(`${API_BASE}/admin/users/${userId}/reject`, {}, authHeader());
      fetchPendingUsers();
      fetchAllUsers();
      fetchStats();
      fetchAuditLog();
      notifySuccess('Signup rejected', targetEmail || '');
    } catch (error) {
      console.error('Failed to reject user', error);
      notifyError('Could not reject user', error.response?.data?.detail || '');
    }
  };

  const handlePromote = async (userId, targetEmail) => {
    const confirmed = await confirmDialog('Promote this user to admin?', targetEmail || '', 'Promote', false);
    if (!confirmed) return;
    try {
      await axios.post(`${API_BASE}/admin/users/${userId}/promote`, {}, authHeader());
      fetchAllUsers();
      fetchAuditLog();
      notifySuccess('User promoted to admin', targetEmail || '');
    } catch (error) {
      console.error('Failed to promote user', error);
      notifyError('Could not promote user', error.response?.data?.detail || '');
    }
  };

  const handleDeleteUser = async (userId, userEmailToDelete) => {
    const confirmed = await confirmDialog(
      `Permanently delete ${userEmailToDelete}?`,
      "This can't be undone.",
      'Delete'
    );
    if (!confirmed) return;
    try {
      await axios.delete(`${API_BASE}/admin/users/${userId}`, authHeader());
      fetchAllUsers();
      fetchStats();
      fetchAuditLog();
      notifySuccess('User deleted', userEmailToDelete || '');
    } catch (error) {
      console.error('Failed to delete user', error);
      notifyError('Could not delete user', error.response?.data?.detail || '');
    }
  };

  /* ================= Chat ================= */

  const handleChat = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;

    const userQuestion = query;
    setQuery('');
    setChatError('');

    setChatHistory((prev) => [
      ...prev,
      { id: `temp-user-${Date.now()}`, sender: 'user', text: userQuestion, timestamp: new Date().toISOString() },
      { id: `temp-bot-${Date.now()}`, sender: 'bot', text: '', citations: [], timestamp: new Date().toISOString() },
    ]);

    setLoading(true);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const savedToken = localStorage.getItem('token');
      const response = await fetch(`${API_BASE}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${savedToken}`,
        },
        body: JSON.stringify({
          question: userQuestion,
          engine,
          conversation_id: activeConversationId,
        }),
        signal: controller.signal,
      });

      if (response.status === 429) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.detail || 'Rate limit exceeded. Please slow down.');
      }
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.detail || 'Failed to fetch response');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let rawText = '';
      let resolvedConversationId = activeConversationId;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;

        rawText += decoder.decode(value, { stream: true });

        const metaIndex = rawText.indexOf(META_MARKER);
        const displayText = metaIndex !== -1 ? rawText.slice(0, metaIndex) : rawText;

        setChatHistory((prev) => {
          const updated = [...prev];
          const last = updated[updated.length - 1];
          updated[updated.length - 1] = { ...last, sender: 'bot', text: displayText };
          return updated;
        });
      }

      const metaIndex = rawText.indexOf(META_MARKER);
      if (metaIndex !== -1) {
        try {
          const meta = JSON.parse(rawText.slice(metaIndex + META_MARKER.length));
          resolvedConversationId = meta.conversation_id;
        } catch {
          // ignore malformed trailer
        }
      }

      // Re-sync from the DB so we get real message ids (needed for feedback) and citations.
      if (resolvedConversationId) {
        setActiveConversationId(resolvedConversationId);
        await fetchMessages(resolvedConversationId);
        loadConversations();
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        // User hit "Stop" — keep whatever partial answer streamed in so far
        // rather than discarding it like a real error would.
        setChatHistory((prev) => {
          const updated = [...prev];
          const last = updated[updated.length - 1];
          if (last && last.sender === 'bot') {
            updated[updated.length - 1] = {
              ...last,
              text: `${last.text || ''}\n\n*(Stopped by you)*`,
            };
          }
          return updated;
        });
      } else {
        console.error('Chat error:', err);
        setChatError(err.message || 'Failed to connect to the assistant.');
        setChatHistory((prev) => prev.slice(0, -2));
        setQuery(userQuestion);
      }
    } finally {
      setLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleStopGenerating = () => {
    abortControllerRef.current?.abort();
  };

  /* ================= Voice input (mic dictation) ================= */

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredType = 'audio/webm';
      const mimeType = MediaRecorder.isTypeSupported(preferredType) ? preferredType : '';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      audioChunksRef.current = [];
      micCancelledRef.current = false;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        // Release the mic indicator in the browser tab immediately,
        // don't wait on the upload/transcription round trip.
        stream.getTracks().forEach((track) => track.stop());
        setIsRecording(false);
        setIsPaused(false);

        // Cancel button was hit — discard whatever was captured, skip
        // the upload/transcription entirely.
        if (micCancelledRef.current) {
          audioChunksRef.current = [];
          return;
        }

        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        audioChunksRef.current = [];
        if (blob.size === 0) return;

        setTranscribing(true);
        try {
          const formData = new FormData();
          formData.append('file', blob, 'recording.webm');
          const response = await axios.post(`${API_BASE}/transcribe`, formData, authHeader());
          const text = (response.data.text || '').trim();
          if (text) {
            // Append rather than overwrite — lets someone dictate a
            // follow-up onto text they already typed.
            setQuery((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
          } else {
            notifyInfo('No speech detected', 'Try again a little closer to the mic.');
          }
        } catch (error) {
          console.error('Transcription failed', error);
          notifyError('Could not transcribe audio', error.response?.data?.detail || 'Please try again.');
        } finally {
          setTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setIsPaused(false);
    } catch (error) {
      console.error('Microphone access failed', error);
      notifyError('Microphone access needed', 'Allow microphone access in your browser to use voice input.');
    }
  };

  // Checkmark button — stop recording and send what was captured off for
  // transcription (recorder.onstop above handles the actual upload).
  const handleMicConfirm = () => {
    micCancelledRef.current = false;
    mediaRecorderRef.current?.stop();
  };

  // ✕ button — stop recording but discard it, no transcription, no text
  // gets dropped into the input.
  const handleMicCancel = () => {
    micCancelledRef.current = true;
    mediaRecorderRef.current?.stop();
  };

  // Pause/resume toggle. Not all browsers support MediaRecorder.pause()
  // (notably older Safari) — if it's missing, this just quietly no-ops
  // rather than throwing, so the cancel/confirm buttons still work fine
  // even where pause isn't available.
  const handleMicPauseToggle = () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder) return;
    if (recorder.state === 'recording' && typeof recorder.pause === 'function') {
      recorder.pause();
      setIsPaused(true);
    } else if (recorder.state === 'paused' && typeof recorder.resume === 'function') {
      recorder.resume();
      setIsPaused(false);
    }
  };


  /* ================= E-commerce Analytics Chat ================= */

  const loadEcomConversations = async () => {
    try {
      const response = await axios.get(`${API_BASE}/ecommerce/conversations`, authHeader());
      setEcomConversations(response.data);
    } catch (error) {
      console.error('Failed to load ecommerce conversations', error);
    }
  };

  const fetchEcomMessages = async (conversationId) => {
    try {
      const response = await axios.get(`${API_BASE}/ecommerce/history`, {
        ...authHeader(),
        params: { conversation_id: conversationId },
      });
      setEcomChatHistory(response.data);
    } catch (error) {
      console.error('Failed to load ecommerce conversation history', error);
      notifyError('Could not load that conversation', error.response?.data?.detail || 'Please try again.');
    }
  };

  const handleSelectEcomConversation = (id) => {
    if (inputRef.current) {
      inputRef.current.focus();
    }
    setEcomActiveConversationId(id);
    setEcomError('');
    fetchEcomMessages(id);
  };

  const handleNewEcomConversation = () => {
    setEcomActiveConversationId(null);
    setEcomChatHistory([]);
    setEcomError('');
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  const handleDeleteEcomConversation = async (id) => {
    const target = ecomConversations.find((c) => c.id === id);
    const confirmed = await confirmDialog(
      'Delete this analysis?',
      target?.title ? `"${target.title}" can't be recovered after this.` : "This can't be undone.",
      'Delete'
    );
    if (!confirmed) return;
    try {
      await axios.delete(`${API_BASE}/ecommerce/conversations/${id}`, authHeader());
      if (ecomActiveConversationId === id) {
        setEcomActiveConversationId(null);
        setEcomChatHistory([]);
      }
      loadEcomConversations();
      notifySuccess('Analysis deleted', target?.title || '');
    } catch (error) {
      console.error('Failed to delete ecommerce conversation', error);
      notifyError('Could not delete conversation', error.response?.data?.detail || '');
    }
  };

  const handleRenameEcomConversation = async (id, currentTitle) => {
    const newTitle = window.prompt('Rename analysis', currentTitle);
    if (!newTitle || !newTitle.trim()) return;
    try {
      await axios.patch(`${API_BASE}/ecommerce/conversations/${id}`, { title: newTitle.trim() }, authHeader());
      loadEcomConversations();
    } catch (error) {
      console.error('Failed to rename ecommerce conversation', error);
    }
  };

  const handleEcomSearch = async (term) => {
    setEcomSearchTerm(term);
    if (!term.trim()) {
      setEcomSearchResults([]);
      setShowEcomSearchResults(false);
      return;
    }
    try {
      const response = await axios.get(`${API_BASE}/ecommerce/history/search`, {
        ...authHeader(),
        params: { q: term },
      });
      setEcomSearchResults(response.data);
      setShowEcomSearchResults(true);
    } catch (error) {
      console.error('Ecommerce search failed', error);
      notifyError('Search failed', error.response?.data?.detail || 'Please try again.');
    }
  };

  const clearEcomSearch = () => {
    setEcomSearchTerm('');
    setEcomSearchResults([]);
    setShowEcomSearchResults(false);
  };

  const jumpToEcomSearchResult = (result) => {
    setShowEcomSearchResults(false);
    setEcomSearchTerm('');
    if (result.conversation_id) {
      handleSelectEcomConversation(result.conversation_id);
    }
  };
  const handleLocalChat = async (e) => {
    e.preventDefault();
    if (!localQuery.trim()) return;

    const userQuestion = localQuery;
    setLocalQuery('');
    setLocalError('');

    setLocalChatHistory((prev) => [
      ...prev,
      { id: `temp-user-${Date.now()}`, sender: 'user', text: userQuestion, timestamp: new Date().toISOString() },
      { id: `temp-bot-${Date.now()}`, sender: 'bot', text: '', timestamp: new Date().toISOString() },
    ]);
    setLocalLoading(true);

    const controller = new AbortController();
    localAbortControllerRef.current = controller;

    try {
      const savedToken = localStorage.getItem('token');
      // Pointing to the new backend endpoint for the local database
      const response = await fetch(`${API_BASE}/ecommerce/local/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${savedToken}`,
        },
        body: JSON.stringify({ question: userQuestion, conversation_id: localActiveConversationId, engine: localEngine }),
        signal: controller.signal,
      });

      if (response.status === 429) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.detail || 'Rate limit exceeded. Please slow down.');
      }
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.detail || 'Failed to fetch response');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let rawText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        rawText += decoder.decode(value, { stream: true });

        const metaIndex = rawText.indexOf(ECOM_META_MARKER);
        const displayText = metaIndex !== -1 ? rawText.slice(0, metaIndex) : rawText;

        setLocalChatHistory((prev) => {
          const updated = [...prev];
          const last = updated[updated.length - 1];
          updated[updated.length - 1] = { ...last, sender: 'bot', text: displayText };
          return updated;
        });
      }

      const metaIndex = rawText.indexOf(ECOM_META_MARKER);
      if (metaIndex !== -1) {
        try {
          const meta = JSON.parse(rawText.slice(metaIndex + ECOM_META_MARKER.length));
          setLocalActiveConversationId(meta.conversation_id);
          setLocalChatHistory((prev) => {
            const updated = [...prev];
            const last = updated[updated.length - 1];
            updated[updated.length - 1] = {
              ...last,
              sql: meta.sql,
              explanation: meta.explanation,
              columns: meta.columns,
              rows: meta.rows,
            };
            return updated;
          });
          // Assuming you also duplicate loadEcomConversations to loadLocalConversations()
          // loadLocalConversations(); 
        } catch {
          // ignore malformed trailer
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        setLocalChatHistory((prev) => {
          const updated = [...prev];
          const last = updated[updated.length - 1];
          if (last && last.sender === 'bot') {
            updated[updated.length - 1] = { ...last, text: `${last.text || ''}\n\n*(Stopped by you)*` };
          }
          return updated;
        });
      } else {
        console.error('Local DB chat error:', err);
        setLocalError(err.message || 'Failed to connect to the local analytics assistant.');
        setLocalChatHistory((prev) => prev.slice(0, -2));
        setLocalQuery(userQuestion);
      }
    } finally {
      setLocalLoading(false);
      localAbortControllerRef.current = null;
    }
  };

  const handleStopLocalGenerating = () => {
    localAbortControllerRef.current?.abort();
  };

  const handleEcomChat = async (e) => {
    e.preventDefault();
    if (!ecomQuery.trim()) return;

    const userQuestion = ecomQuery;
    setEcomQuery('');
    setEcomError('');

    setEcomChatHistory((prev) => [
      ...prev,
      { id: `temp-user-${Date.now()}`, sender: 'user', text: userQuestion, timestamp: new Date().toISOString() },
      { id: `temp-bot-${Date.now()}`, sender: 'bot', text: '', timestamp: new Date().toISOString() },
    ]);
    setEcomLoading(true);

    const controller = new AbortController();
    ecomAbortControllerRef.current = controller;

    try {
      const savedToken = localStorage.getItem('token');
      const response = await fetch(`${API_BASE}/ecommerce/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${savedToken}`,
        },
        body: JSON.stringify({ question: userQuestion, conversation_id: ecomActiveConversationId, engine: ecomEngine }),
        signal: controller.signal,
      });

      if (response.status === 429) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.detail || 'Rate limit exceeded. Please slow down.');
      }
      if (!response.ok) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody.detail || 'Failed to fetch response');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let rawText = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        rawText += decoder.decode(value, { stream: true });

        const metaIndex = rawText.indexOf(ECOM_META_MARKER);
        const displayText = metaIndex !== -1 ? rawText.slice(0, metaIndex) : rawText;

        setEcomChatHistory((prev) => {
          const updated = [...prev];
          const last = updated[updated.length - 1];
          updated[updated.length - 1] = { ...last, sender: 'bot', text: displayText };
          return updated;
        });
      }

      const metaIndex = rawText.indexOf(ECOM_META_MARKER);
      if (metaIndex !== -1) {
        try {
          const meta = JSON.parse(rawText.slice(metaIndex + ECOM_META_MARKER.length));
          setEcomActiveConversationId(meta.conversation_id);
          setEcomChatHistory((prev) => {
            const updated = [...prev];
            const last = updated[updated.length - 1];
            updated[updated.length - 1] = {
              ...last,
              sql: meta.sql,
              explanation: meta.explanation,
              columns: meta.columns,
              rows: meta.rows,
            };
            return updated;
          });
          loadEcomConversations();
        } catch {
          // ignore malformed trailer
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        setEcomChatHistory((prev) => {
          const updated = [...prev];
          const last = updated[updated.length - 1];
          if (last && last.sender === 'bot') {
            updated[updated.length - 1] = { ...last, text: `${last.text || ''}\n\n*(Stopped by you)*` };
          }
          return updated;
        });
      } else {
        console.error('Ecommerce chat error:', err);
        setEcomError(err.message || 'Failed to connect to the analytics assistant.');
        setEcomChatHistory((prev) => prev.slice(0, -2));
        setEcomQuery(userQuestion);
      }
    } finally {
      setEcomLoading(false);
      ecomAbortControllerRef.current = null;
    }
  };
  // Local DB (GlobalTech) State Variables
  const [localQuery, setLocalQuery] = useState('');
  const [localIsRecording, setLocalIsRecording] = useState(false);
  const [localIsPaused, setLocalIsPaused] = useState(false);
  const [localTranscribing, setLocalTranscribing] = useState(false);
  const [localChatHistory, setLocalChatHistory] = useState([]);
  const [localLoading, setLocalLoading] = useState(false);
  const [localError, setLocalError] = useState('');
  const [localConversations, setLocalConversations] = useState([]);
  const [localActiveConversationId, setLocalActiveConversationId] = useState(null);
  const [localExpandedSql, setLocalExpandedSql] = useState({});

  const [localSearchTerm, setLocalSearchTerm] = useState('');
  const [localSearchResults, setLocalSearchResults] = useState([]);
  const [showLocalSearchResults, setShowLocalSearchResults] = useState(false);

  const localSearchBoxRef = useRef(null);
  const localAbortControllerRef = useRef(null);
  const localMessagesEndRef = useRef(null);
  const localAudioChunksRef = useRef([]);
  const localMicCancelledRef = useRef(false);
  const localMediaRecorderRef = useRef(null);
  const handleStopEcomGenerating = () => {
    ecomAbortControllerRef.current?.abort();
  };
  const startLocalRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredType = 'audio/webm';
      const mimeType = MediaRecorder.isTypeSupported(preferredType) ? preferredType : '';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      localAudioChunksRef.current = [];
      localMicCancelledRef.current = false;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) localAudioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setLocalIsRecording(false);
        setLocalIsPaused(false);

        if (localMicCancelledRef.current) {
          localAudioChunksRef.current = [];
          return;
        }

        const blob = new Blob(localAudioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        localAudioChunksRef.current = [];
        if (blob.size === 0) return;

        setLocalTranscribing(true);
        try {
          const formData = new FormData();
          formData.append('file', blob, 'recording.webm');
          const response = await axios.post(`${API_BASE}/transcribe`, formData, authHeader());
          const text = (response.data.text || '').trim();
          if (text) {
            setLocalQuery((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
          } else {
            notifyInfo('No speech detected', 'Try again a little closer to the mic.');
          }
        } catch (error) {
          console.error('Transcription failed', error);
          notifyError('Could not transcribe audio', error.response?.data?.detail || 'Please try again.');
        } finally {
          setLocalTranscribing(false);
        }
      };

      localMediaRecorderRef.current = recorder;
      recorder.start();
      setLocalIsRecording(true);
      setLocalIsPaused(false);
    } catch (error) {
      console.error('Microphone access failed', error);
      notifyError('Microphone access needed', 'Allow microphone access in your browser to use voice input.');
    }
  };

  const handleLocalMicConfirm = () => {
    localMicCancelledRef.current = false;
    localMediaRecorderRef.current?.stop();
  };

  const handleLocalMicCancel = () => {
    localMicCancelledRef.current = true;
    localMediaRecorderRef.current?.stop();
  };

  const handleLocalMicPauseToggle = () => {
    const recorder = localMediaRecorderRef.current;
    if (!recorder) return;
    if (recorder.state === 'recording' && typeof recorder.pause === 'function') {
      recorder.pause();
      setLocalIsPaused(true);
    } else if (recorder.state === 'paused' && typeof recorder.resume === 'function') {
      recorder.resume();
      setLocalIsPaused(false);
    }
  };

  const startEcomRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredType = 'audio/webm';
      const mimeType = MediaRecorder.isTypeSupported(preferredType) ? preferredType : '';
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      ecomAudioChunksRef.current = [];
      ecomMicCancelledRef.current = false;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) ecomAudioChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        setEcomIsRecording(false);
        setEcomIsPaused(false);

        if (ecomMicCancelledRef.current) {
          ecomAudioChunksRef.current = [];
          return;
        }

        const blob = new Blob(ecomAudioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        ecomAudioChunksRef.current = [];
        if (blob.size === 0) return;

        setEcomTranscribing(true);
        try {
          const formData = new FormData();
          formData.append('file', blob, 'recording.webm');
          const response = await axios.post(`${API_BASE}/transcribe`, formData, authHeader());
          const text = (response.data.text || '').trim();
          if (text) {
            setEcomQuery((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text));
          } else {
            notifyInfo('No speech detected', 'Try again a little closer to the mic.');
          }
        } catch (error) {
          console.error('Transcription failed', error);
          notifyError('Could not transcribe audio', error.response?.data?.detail || 'Please try again.');
        } finally {
          setEcomTranscribing(false);
        }
      };

      ecomMediaRecorderRef.current = recorder;
      recorder.start();
      setEcomIsRecording(true);
      setEcomIsPaused(false);
    } catch (error) {
      console.error('Microphone access failed', error);
      notifyError('Microphone access needed', 'Allow microphone access in your browser to use voice input.');
    }
  };

  const handleEcomMicConfirm = () => {
    ecomMicCancelledRef.current = false;
    ecomMediaRecorderRef.current?.stop();
  };

  const handleEcomMicCancel = () => {
    ecomMicCancelledRef.current = true;
    ecomMediaRecorderRef.current?.stop();
  };

  const handleEcomMicPauseToggle = () => {
    const recorder = ecomMediaRecorderRef.current;
    if (!recorder) return;
    if (recorder.state === 'recording' && typeof recorder.pause === 'function') {
      recorder.pause();
      setEcomIsPaused(true);
    } else if (recorder.state === 'paused' && typeof recorder.resume === 'function') {
      recorder.resume();
      setEcomIsPaused(false);
    }
  };

  const toggleSqlExpand = (key) => {
    setExpandedSql((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  /* ================= PDF export ================= */

  const handleExportConversationPdf = async () => {
    if (!activeConversationId) return;
    try {
      const response = await axios.get(`${API_BASE}/conversations/${activeConversationId}/export/pdf`, {
        ...authHeader(),
        responseType: 'blob',
      });
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `conversation_${activeConversationId}.pdf`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to export conversation as PDF', error);
      // The request used responseType: 'blob', so an error response body
      // (FastAPI's {"detail": "..."} JSON) arrives as a Blob too, not a
      // plain object — it has to be read and parsed before we can show it.
      let detail = 'Could not export this conversation as a PDF.';
      const errBlob = error.response?.data;
      if (errBlob instanceof Blob) {
        try {
          const text = await errBlob.text();
          const parsed = JSON.parse(text);
          if (parsed?.detail) detail = parsed.detail;
        } catch {
          // Response wasn't JSON (e.g. a network error) — keep the fallback message.
        }
      } else if (error.response?.data?.detail) {
        detail = error.response.data.detail;
      }
      setChatError(detail);
    }
  };

  const handleOpenCitation = async (source, page) => {
    try {
      const response = await axios.get(`${API_BASE}/documents/${encodeURIComponent(source)}`, {
        ...authHeader(),
        responseType: 'blob',
      });
      const blobUrl = window.URL.createObjectURL(new Blob([response.data], { type: 'application/pdf' }));
      // Browsers' built-in PDF viewer understands a #page=N fragment on the URL
      // to jump straight to that page instead of opening at page 1.
      window.open(page ? `${blobUrl}#page=${page}` : blobUrl, '_blank');
    } catch (error) {
      console.error('Failed to open cited document', error);
      let detail = 'Could not open that document.';
      const errBlob = error.response?.data;
      if (errBlob instanceof Blob) {
        try {
          const text = await errBlob.text();
          const parsed = JSON.parse(text);
          if (parsed?.detail) detail = parsed.detail;
        } catch {
          // not JSON, keep fallback
        }
      }
      notifyError('Could not open document', detail);
    }
  };

  /* ================= Auth View ================= */
  if (!token) {
    const showResetConfirm = Boolean(resetToken);

    return (
      <div className="auth-container">
        <button className="theme-toggle-btn" style={{ position: 'absolute', top: 24, right: 24 }} onClick={toggleTheme} title="Toggle theme">
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </button>
        <div className="auth-shell">
          <div className="auth-brand-panel">
            <div className="brand-grid" aria-hidden="true"></div>
            <div className="brand-content">
              <div className="brand-mark-row">
                <BrandMark />
                <span className="brand-name">GlobalTech</span>
              </div>
              <h1 className="brand-headline">Policy answers,<br />without the search.</h1>
              <p className="brand-tagline">
                Ask in plain language. Get grounded answers straight from the employee handbook and policy library — nothing invented, nothing outdated.
              </p>
              <ul className="brand-features">
                <li><span className="feature-icon"><CheckIcon /></span>Sourced directly from GlobalTech policy documents, with citations</li>
                <li><span className="feature-icon"><CheckIcon /></span>Choice of local or cloud AI engine</li>
                <li><span className="feature-icon"><CheckIcon /></span>Every account reviewed before first access</li>
                <li><span className="feature-icon"><CheckIcon /></span>Chat logs encrypted at rest</li>
              </ul>

              {publicStats && (
                <div className="poster-stat-badge">
                  <span className="poster-stat-value">{publicStats.total_questions.toLocaleString()}</span>
                  <span className="poster-stat-label">policy questions answered so far</span>
                </div>
              )}
            </div>
          </div>

          <div className="auth-form-panel">
            <div className="auth-card">
              {showResetConfirm ? (
                <>
                  <h2>Set a new password</h2>
                  <p className="auth-subtitle">Choose a strong new password for your account</p>
                  <form onSubmit={handleResetPasswordConfirm} className="auth-form">
                    <label className="field-label" htmlFor="new-password">New password</label>
                    <div className="password-field-wrap">
                      <input
                        id="new-password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => { setPassword(e.target.value); setPasswordError(''); }}
                        className={passwordError ? 'input-invalid' : ''}
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle-btn"
                        onClick={() => setShowPassword((s) => !s)}
                        tabIndex={-1}
                        title={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <PasswordHideIcon /> : <PasswordShowIcon />}
                      </button>
                    </div>
                    {passwordError && <p className="field-error">{passwordError}</p>}
                    <p className="password-hint">At least 8 characters, one capital letter, one special character.</p>

                    <label className="field-label" htmlFor="confirm-new-password">Confirm new password</label>
                    <div className="password-field-wrap">
                      <input
                        id="confirm-new-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle-btn"
                        onClick={() => setShowConfirmPassword((s) => !s)}
                        tabIndex={-1}
                        title={showConfirmPassword ? 'Hide password' : 'Show password'}
                      >
                        {showConfirmPassword ? <PasswordHideIcon /> : <PasswordShowIcon />}
                      </button>
                    </div>

                    <button type="submit" className="auth-btn" disabled={authLoading}>
                      {authLoading && <span className="auth-btn-spinner" />}
                      {authLoading ? 'Updating…' : 'Update password'}
                    </button>
                  </form>
                  {statusMsg && <p className="status-msg status-success">{statusMsg}</p>}
                </>
              ) : showOtpStep ? (
                <>
                  <h2>Verify your email</h2>
                  <p className="auth-subtitle">We sent a 6-digit code to {pendingSignupEmail}</p>
                  <form onSubmit={handleVerifyOtp} className="auth-form">
                    <label className="field-label" htmlFor="otp-code">Verification code</label>
                    <input
                      id="otp-code"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="123456"
                      value={otpCode}
                      onChange={(e) => { setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6)); setOtpError(''); }}
                      className={otpError ? 'input-invalid' : ''}
                      autoFocus
                      required
                    />
                    {otpError && <p className="field-error">{otpError}</p>}
                    <p className="password-hint">The code expires in 10 minutes.</p>

                    <button type="submit" className="auth-btn" disabled={otpLoading}>
                      {otpLoading && <span className="auth-btn-spinner" />}
                      {otpLoading ? 'Verifying…' : 'Verify & create account'}
                    </button>
                  </form>
                  <p
                    className="toggle-auth"
                    onClick={handleResendOtp}
                    style={resendCooldown > 0 ? { opacity: 0.5, cursor: 'default' } : {}}
                  >
                    {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : "Didn't get a code? Resend it"}
                  </p>
                  <p
                    className="toggle-auth"
                    onClick={() => { setShowOtpStep(false); setIsLogin(true); setOtpCode(''); setOtpError(''); setEmail(''); }}
                  >
                    Back to log in
                  </p>
                </>
              ) : showForgotPassword ? (
                <>
                  <h2>Reset your password</h2>
                  <p className="auth-subtitle">We'll email you a reset link</p>
                  <form onSubmit={handleForgotPasswordRequest} className="auth-form">
                    <label className="field-label" htmlFor="reset-email">Email address</label>
                    <input
                      id="reset-email"
                      type="email"
                      placeholder="you@globaltech.com"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); setEmailError(''); }}
                      className={emailError ? 'input-invalid' : ''}
                      required
                    />
                    {emailError && <p className="field-error">{emailError}</p>}

                    <button type="submit" className="auth-btn" disabled={authLoading}>
                      {authLoading && <span className="auth-btn-spinner" />}
                      {authLoading ? 'Sending…' : 'Send reset link'}
                    </button>
                  </form>
                  {statusMsg && <p className="status-msg status-success">{statusMsg}</p>}
                  <p className="toggle-auth" onClick={() => { setShowForgotPassword(false); setStatusMsg(''); }}>
                    Back to log in
                  </p>
                </>
              ) : (
                <>
                  <h2>{isLogin ? 'Welcome back' : 'Create your account'}</h2>
                  <p className="auth-subtitle">{isLogin ? 'Sign in to continue to the assistant' : 'Register to request access'}</p>

                  {isLogin && (
                    <div className="info-banner">
                      New accounts require admin approval before you can sign in.
                    </div>
                  )}

                  <form onSubmit={handleAuth} autoComplete="on" className="auth-form">
                    <label className="field-label" htmlFor="email">Email address</label>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      placeholder="you@globaltech.com"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); setEmailError(''); }}
                      onBlur={() => setEmailError(validateEmail(email))}
                      autoComplete={isLogin ? 'username' : 'email'}
                      className={emailError ? 'input-invalid' : ''}
                      required
                    />
                    {emailError && <p className="field-error">{emailError}</p>}

                    <label className="field-label" htmlFor="password">Password</label>
                    <div className="password-field-wrap">
                      <input
                        id="password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        placeholder="••••••••"
                        value={password}
                        onChange={(e) => { setPassword(e.target.value); setPasswordError(''); }}
                        onBlur={() => { if (!isLogin) setPasswordError(validatePassword(password)); }}
                        autoComplete={isLogin ? 'current-password' : 'new-password'}
                        className={passwordError ? 'input-invalid' : ''}
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle-btn"
                        onClick={() => setShowPassword((s) => !s)}
                        tabIndex={-1}
                        title={showPassword ? 'Hide password' : 'Show password'}
                      >
                        {showPassword ? <PasswordHideIcon /> : <PasswordShowIcon />}
                      </button>
                    </div>
                    {!isLogin && !passwordError && (
                      <p className="password-hint">At least 8 characters, one capital letter, one special character.</p>
                    )}
                    {passwordError && <p className="field-error">{passwordError}</p>}

                    {!isLogin && (
                      <>
                        <label className="field-label" htmlFor="confirmPassword">Confirm password</label>
                        <div className="password-field-wrap">
                          <input
                            id="confirmPassword"
                            name="confirmPassword"
                            type={showConfirmPassword ? 'text' : 'password'}
                            placeholder="••••••••"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            autoComplete="new-password"
                            required
                          />
                          <button
                            type="button"
                            className="password-toggle-btn"
                            onClick={() => setShowConfirmPassword((s) => !s)}
                            tabIndex={-1}
                            title={showConfirmPassword ? 'Hide password' : 'Show password'}
                          >
                            {showConfirmPassword ? <PasswordHideIcon /> : <PasswordShowIcon />}
                          </button>
                        </div>
                      </>
                    )}

                    {isLogin && (
                      <p className="forgot-password-link" onClick={() => { setShowForgotPassword(true); setStatusMsg(''); }}>
                        Forgot password?
                      </p>
                    )}

                    <button type="submit" className="auth-btn" disabled={authLoading}>
                      {authLoading && <span className="auth-btn-spinner" />}
                      {authLoading ? (isLogin ? 'Logging in…' : 'Creating account…') : (isLogin ? 'Log in' : 'Request access')}
                    </button>
                  </form>

                  {isLogin && (
                    <>
                      <p className="auth-divider">or</p>
                      <div className="google-signin-wrap" ref={googleBtnWrapRef}>
                        <GoogleLogin
                          onSuccess={async (credentialResponse) => {
                            try {
                              const res = await axios.post(`${API_BASE}/auth/google`, {
                                credential: credentialResponse.credential,
                              });
                              if (res.data.pending_approval) {
                                notifyInfo('Account created', res.data.message);
                                return;
                              }
                              const fetchedToken = res.data.access_token;
                              setToken(fetchedToken);
                              localStorage.setItem('token', fetchedToken);
                              const loggedInAsAdmin = await checkAdminStatus(fetchedToken);
                              setAdminStatus(loggedInAsAdmin);
                              loadConversations(fetchedToken);
                              notifySuccess('Logged in with Google');
                              if (inputRef.current) inputRef.current.focus();
                            } catch (err) {
                              notifyError('Google login failed', err.response?.data?.detail || '');
                            }
                          }}
                          onError={() => notifyError('Google login failed')}
                          theme={theme === 'dark' ? 'filled_black' : 'outline'}
                          shape="rectangular"
                          size="large"
                          width={googleBtnWidth}
                        />
                      </div>
                    </>
                  )}

                  {statusMsg && (
                    <p className={`status-msg ${statusMsg.toLowerCase().includes('created') || statusMsg.toLowerCase().includes('approved') ? 'status-success' : 'status-error'}`}>
                      {statusMsg}
                    </p>
                  )}

                  <p className="toggle-auth" onClick={toggleAuthMode}>
                    {isLogin ? "Don't have an account? Sign up" : 'Already have an account? Log in'}
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const initial = (userEmail || 'U').trim().charAt(0).toUpperCase();
  const maxDaily = Math.max(1, ...dailyStats.map((d) => d.count));

  // Consolidates the three parallel conversation-list state groups (policy /
  // ecommerce / local) behind one interface so the unified sidebar below can
  // render "Recents" generically without three near-identical JSX blocks.
  const recentsByMode = {
    policy: {
      label: 'Recents', newLabel: '+ New chat',
      items: conversations, activeId: activeConversationId,
      onNew: handleNewConversation, onSelect: handleSelectConversation,
      onRename: handleRenameConversation, onDelete: handleDeleteConversation,
      searchTerm, onSearch: handleSearch, onClearSearch: clearSearch,
      searchRef: searchBoxRef, searchPlaceholder: 'Search chat history…',
    },
    ecommerce: {
      label: 'Recents', newLabel: '+ New analysis',
      items: ecomConversations, activeId: ecomActiveConversationId,
      onNew: handleNewEcomConversation, onSelect: handleSelectEcomConversation,
      onRename: handleRenameEcomConversation, onDelete: handleDeleteEcomConversation,
      searchTerm: ecomSearchTerm, onSearch: handleEcomSearch, onClearSearch: clearEcomSearch,
      searchRef: ecomSearchBoxRef, searchPlaceholder: 'Search analyses…',
    },
    local: {
      label: 'Recents', newLabel: '+ New analysis',
      items: localConversations, activeId: localActiveConversationId,
      onNew: handleNewLocalConversation, onSelect: handleSelectLocalConversation,
      onRename: handleRenameLocalConversation, onDelete: handleDeleteLocalConversation,
      searchTerm: localSearchTerm, onSearch: handleLocalSearch, onClearSearch: clearLocalSearch,
      searchRef: localSearchBoxRef, searchPlaceholder: 'Search local analyses…',
    },
  };
  const activeRecents = chatMode ? recentsByMode[chatMode] : null;

  const modeOptions = [
    {
      key: 'policy', label: 'Policy Assistant', icon: '📄',
      desc: 'Ask about GlobalTech policies, guidelines, and handbooks — with citations from the official documents.',
    },
    {
      key: 'ecommerce', label: 'Market Analytics', icon: '🛍️',
      desc: "Compare pricing, fits, and availability across Pakistani clothing brands like Outfitters and Levi's.",
    },
    {
      key: 'local', label: 'E-commerce Analytics', icon: '📊',
      desc: "Ask data questions about your company's revenue, orders, products, and customers.",
    },
  ];

  /* ================= Main App Shell ================= */
  return (
    <div className="app-shell">
      <aside className={`app-sidebar ${!sidebarOpen ? 'app-sidebar-collapsed' : ''}`}>
        <div className="app-sidebar-content">

          <div className="asb-header">
            <span className="asb-wordmark">GlobalTech</span>
            <button
              className="asb-icon-btn"
              onClick={() => setSidebarOpen((o) => !o)}
              title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
            >
              <SidebarToggleIcon />
            </button>
          </div>

          {chatMode && activeRecents && (
            <button className="asb-row asb-row-primary" onClick={activeRecents.onNew}>
              <span className="asb-row-icon asb-row-icon-plus">+</span>
              <span className="asb-row-label">{activeRecents.newLabel}</span>
            </button>
          )}

          <nav className="asb-nav">
            <button
              className={`asb-row ${view === 'chat' ? 'asb-row-active' : ''}`}
              onClick={() => {
                setView('chat')
                if (inputRef.current) {
                  inputRef.current.focus();
                }
              }}
            >
              <span className="asb-row-icon"><ChatRailIcon /></span>
              <span className="asb-row-label">Chats</span>
            </button>

            {isAdmin && (
              <button
                className={`asb-row ${view === 'dashboard' ? 'asb-row-active' : ''}`}
                onClick={openDashboard}
              >
                <span className="asb-row-icon"><DashboardIcon /></span>
                <span className="asb-row-label">Dashboard</span>
              </button>
            )}
            <button
              className={`asb-row ${view === 'salestrends' ? 'asb-row-active' : ''}`}
              onClick={openSalesTrends}
            >
              <span className="asb-row-icon"><AnalyticsRailIcon /></span>
              <span className="asb-row-label">Sales Trends</span>
            </button>
            <button
              className={`asb-row ${view === 'sessions' ? 'asb-row-active' : ''}`}
              onClick={openSessions}
            >
              <span className="asb-row-icon"><SessionsRailIcon /></span>
              <span className="asb-row-label">Sessions</span>
            </button>
            {isAdmin && (
              <button
                className={`asb-row ${view === 'analytics' ? 'asb-row-active' : ''}`}
                onClick={openAnalytics}
              >
                <span className="asb-row-icon"><AnalyticsRailIcon /></span>
                <span className="asb-row-label">Analytics</span>
              </button>
            )}
            {isAdmin && (
              <button
                className={`asb-row ${view === 'auditlog' ? 'asb-row-active' : ''}`}
                onClick={openAuditLog}
              >
                <span className="asb-row-icon"><AuditLogIcon /></span>
                <span className="asb-row-label">Audit Log</span>
                {pendingUsers.length > 0 && <span className="asb-badge">{pendingUsers.length}</span>}
              </button>
            )}
            <button className="asb-row" onClick={toggleTheme}>
              <span className="asb-row-icon">{theme === 'dark' ? <SunIcon /> : <MoonIcon />}</span>
              <span className="asb-row-label">{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
            </button>
          </nav>

          {chatMode && (
            <>
              <div className="asb-section-label">Assistant</div>
              <nav className="asb-nav">
                <button
                  className="asb-row asb-row-switcher"
                  onClick={() => setChatMode(null)}
                  title="Choose a different assistant"
                >
                  <span className="asb-row-icon asb-row-icon-emoji">
                    {modeOptions.find((m) => m.key === chatMode)?.icon}
                  </span>
                  <span className="asb-row-label">{modeOptions.find((m) => m.key === chatMode)?.label}</span>
                  <span className="asb-switch-pill">Switch</span>
                </button>
              </nav>
            </>
          )}

          {view === 'chat' && chatMode && activeRecents && (
            <>
              <div className="asb-section-row">
                <span className="asb-section-label">{activeRecents.label}</span>
              </div>
              <div className="asb-search-wrap" ref={activeRecents.searchRef}>
                <SearchIcon />
                <input
                  className="asb-search-input"
                  placeholder={activeRecents.searchPlaceholder}
                  value={activeRecents.searchTerm}
                  onChange={(e) => activeRecents.onSearch(e.target.value)}
                  onFocus={() => activeRecents.searchTerm.trim() && (
                    chatMode === 'policy' ? setShowSearchResults(true) :
                      chatMode === 'ecommerce' ? setShowEcomSearchResults(true) :
                        setShowLocalSearchResults(true)
                  )}
                />
                {activeRecents.searchTerm && (
                  <button className="convo-search-clear" onClick={activeRecents.onClearSearch} title="Clear search" type="button">
                    ×
                  </button>
                )}
              </div>

              <div className="asb-list">
                {activeRecents.items.length === 0 && <p className="convo-empty">Nothing here yet.</p>}
                {activeRecents.items.map((c) => (
                  <div
                    key={c.id}
                    className={`asb-item ${activeRecents.activeId === c.id ? 'asb-item-active' : ''}`}
                    onClick={() => activeRecents.onSelect(c.id)}
                  >
                    <span className="asb-item-title">{c.title}</span>
                    <span className="convo-item-actions">
                      <button
                        className="convo-icon-btn"
                        onClick={(e) => { e.stopPropagation(); activeRecents.onRename(c.id, c.title); }}
                        title="Rename"
                      >
                        ✎
                      </button>
                      <button
                        className="convo-icon-btn"
                        onClick={(e) => { e.stopPropagation(); activeRecents.onDelete(c.id); }}
                        title="Delete"
                      >
                        <TrashIcon />
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

        </div>

        <div className="asb-footer">
          <div className={`asb-avatar ${isAdmin ? 'asb-avatar-admin' : ''}`}>
            {initial}
          </div>
          <div className="asb-footer-info">
            <span className="asb-footer-email" title={userEmail}>{userEmail}</span>
            <span className="asb-footer-plan">{isAdmin ? 'Admin plan' : 'Free plan'}</span>
          </div>
          <button className="asb-icon-btn" onClick={handleLogout} title="Log out">
            <LogoutRailIcon />
          </button>
        </div>
      </aside>

      <main className="app-main">
        {view === 'chat' ? (
          chatMode === null ? (
            <div className="bot-picker-view">
              <div className="bot-picker-intro">
                <div className="bot-picker-mark">
                  <BrandMark size={48} />
                </div>
                <h1>Choose your assistant</h1>
                <p>Pick a workspace to get started — you can switch anytime from the sidebar.</p>
              </div>
              <div className="bot-picker-grid">
                {modeOptions.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    className="bot-picker-card"
                    onClick={() => { setChatMode(m.key); if (inputRef.current) inputRef.current.focus(); }}
                  >
                    <span className="bot-picker-icon">{m.icon}</span>
                    <span className="bot-picker-title">{m.label}</span>
                    <span className="bot-picker-desc">{m.desc}</span>
                    <span className="bot-picker-cta">Open assistant →</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              <header className="view-header" style={{ position: 'relative' }}>
                <div>
                  <h1>
                    <span className="header-mode-icon">{modeOptions.find((m) => m.key === chatMode)?.icon}</span>
                    {modeOptions.find((m) => m.key === chatMode)?.label}
                    {isAdmin && <span className="admin-chip"><CrownIcon /> Admin</span>}
                  </h1>
                  <p className="view-subtitle">
                    {chatMode === 'policy'
                      ? 'Ask about GlobalTech policies, guidelines, and handbooks'
                      : chatMode === 'ecommerce'
                        ? 'Ask data questions about products, fits, and pricing of multiple brands'
                        : 'Ask data questions about your company revenue, orders, and customers'}
                  </p>
                </div>
                <div className="header-actions">
                  <button
                    type="button"
                    className="switch-assistant-btn"
                    onClick={() => setChatMode(null)}
                    title="Choose a different assistant"
                  >
                    ⇆ Switch assistant
                  </button>
                  {chatMode === 'policy' && (
                    <>
                      <select
                        value={engine}
                        onChange={(e) => setEngine(e.target.value)}
                        className="engine-select"
                      >
                        <option value="local">Local Engine (Llama 3)</option>
                        <option value="cloud">Cloud Engine (OpenRouter)</option>
                      </select>
                      <button
                        className="export-csv-btn"
                        onClick={handleExportConversationPdf}
                        disabled={!activeConversationId}
                        title={activeConversationId ? 'Export this conversation as a PDF' : 'Select a conversation first'}
                      >
                        ⭳ Export PDF
                      </button>
                    </>
                  )}

                  {chatMode === 'ecommerce' && (
                    <select
                      value={ecomEngine}
                      onChange={(e) => setEcomEngine(e.target.value)}
                      className="engine-select"
                    >
                      <option value="local">Local Engine (Llama 3)</option>
                      <option value="cloud">Cloud Engine (OpenRouter)</option>
                    </select>
                  )}
                  {chatMode === 'local' && (
                    <select
                      value={localEngine}
                      onChange={(e) => setLocalEngine(e.target.value)}
                      className="engine-select"
                    >
                      <option value="local">Local Engine (Llama 3)</option>
                      <option value="cloud">Cloud Engine (OpenRouter)</option>
                    </select>
                  )}
                </div>

                {showSearchResults && searchTerm.trim() && (
                  <div className="search-results-panel">
                    {searchResults.length === 0 ? (
                      <div className="search-result-item">No matches found.</div>
                    ) : (
                      searchResults.map((r) => (
                        <div key={r.id} className="search-result-item" onClick={() => jumpToSearchResult(r)}>
                          <div className="search-result-sender">{r.sender === 'user' ? 'You' : 'Assistant'} · {formatDateTime(r.timestamp)}</div>
                          <div>{r.text.length > 140 ? `${r.text.slice(0, 140)}…` : r.text}</div>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {showEcomSearchResults && ecomSearchTerm.trim() && (
                  <div className="search-results-panel">
                    {ecomSearchResults.length === 0 ? (
                      <div className="search-result-item">No matches found.</div>
                    ) : (
                      ecomSearchResults.map((r) => (
                        <div key={r.id} className="search-result-item" onClick={() => jumpToEcomSearchResult(r)}>
                          <div className="search-result-sender">{r.sender === 'user' ? 'You' : 'Assistant'} · {formatDateTime(r.timestamp)}</div>
                          <div>{r.text.length > 140 ? `${r.text.slice(0, 140)}…` : r.text}</div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </header>


              {chatMode === 'policy' && (
                <>
                  {chatError && <div className="inline-error-banner">{chatError}</div>}

                  <div className="chat-window">
                    {chatHistory.length === 0 && (
                      <div className="empty-state">
                        <BrandMark size={44} />
                        <h3>Ask your first question</h3>
                        <p>Try “How many days of annual leave am I entitled to?” or “What’s the remote-work policy?”</p>
                      </div>
                    )}

                    {chatHistory.map((msg, index) => {
                      const isLast = index === chatHistory.length - 1;
                      const isTyping = msg.sender === 'bot' && msg.text === '' && loading && isLast;
                      const hasRealId = typeof msg.id === 'number';
                      return (
                        <div key={msg.id ?? index} className={`message-row ${msg.sender === 'bot' ? 'row-bot' : 'row-user'}`}>
                          {msg.sender === 'bot' && (
                            <div className="msg-avatar avatar-bot"><BrandMark size={18} /></div>
                          )}
                          <div className="message-col">
                            <div className={`message-bubble ${msg.sender === 'bot' ? 'bot-bubble' : 'user-bubble'}`}>
                              {isTyping ? <TypingDots /> : <div className="message-content"><ReactMarkdown>{msg.text}</ReactMarkdown></div>}
                              {msg.sender === 'bot' && msg.citations && msg.citations.length > 0 && (
                                <div className="citations-row">
                                  {msg.citations.map((c, i) => (
                                    <button
                                      key={i}
                                      type="button"
                                      className="citation-pill citation-pill-clickable"
                                      title={`Open ${c.source}, page ${c.page}`}
                                      onClick={() => handleOpenCitation(c.source, c.page)}
                                    >
                                      📄 {c.source}{c.page ? ` · p.${c.page}` : ''}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                            {!isTyping && (
                              <div className={`message-meta ${msg.sender === 'bot' ? 'meta-bot' : 'meta-user'}`}>
                                <span className="msg-time">{formatTime(msg.timestamp)}</span>
                                {msg.text && (
                                  <div className="msg-feedback">
                                    <button
                                      onClick={() => handleCopy(msg.text, `policy-${msg.id ?? index}`)}
                                      className={`meta-btn icon-btn ${copiedMessageId === `policy-${msg.id ?? index}` ? 'meta-btn-copied' : ''}`}
                                      title="Copy message"
                                    >
                                      {copiedMessageId === `policy-${msg.id ?? index}` ? <CheckIcon /> : <CopyIcon />}
                                    </button>
                                    {msg.sender === 'bot' && hasRealId && (
                                      <>
                                        <button
                                          onClick={() => handleFeedback(msg.id, 'up')}
                                          className={`meta-btn icon-btn ${msg.feedback === 'up' ? 'meta-btn-active-up' : ''}`}
                                          title="Good answer"
                                        >
                                          <ThumbsUpIcon />
                                        </button>
                                        <button
                                          onClick={() => handleFeedback(msg.id, 'down')}
                                          className={`meta-btn icon-btn ${msg.feedback === 'down' ? 'meta-btn-active-down' : ''}`}
                                          title="Needs work"
                                        >
                                          <ThumbsDownIcon />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                          {msg.sender === 'user' && (
                            <div className="msg-avatar avatar-user">{initial}</div>
                          )}
                        </div>
                      );
                    })}

                    <div ref={messagesEndRef} />
                  </div>

                  <form onSubmit={handleChat} className="chat-form">
                    <input
                      ref={inputRef}
                      type="text"
                      placeholder="Type your question..."
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                    {isRecording ? (
                      <div className={`mic-recording-controls ${isPaused ? 'is-paused' : ''}`}>
                        <button
                          type="button"
                          className="mic-action-btn mic-cancel-btn"
                          onClick={handleMicCancel}
                          title="Cancel recording"
                        >
                          <MicCancelIcon />
                        </button>
                        <button
                          type="button"
                          className="mic-action-btn mic-pause-btn"
                          onClick={handleMicPauseToggle}
                          title={isPaused ? 'Resume recording' : 'Pause recording'}
                        >
                          {isPaused ? <MicResumeIcon /> : <MicPauseIcon />}
                        </button>
                        <button
                          type="button"
                          className="mic-action-btn mic-confirm-btn"
                          onClick={handleMicConfirm}
                          title="Stop & transcribe"
                        >
                          <CheckIcon />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="mic-btn"
                        onClick={startRecording}
                        disabled={transcribing}
                        title={transcribing ? 'Transcribing…' : 'Dictate your question'}
                      >
                        {transcribing ? <span className="mic-spinner" /> : <MicIcon />}
                      </button>
                    )}
                    {loading ? (
                      <button type="button" className="stop-btn" onClick={handleStopGenerating}>
                        <StopIcon />
                        <span>Stop</span>
                      </button>
                    ) : (
                      <button type="submit" disabled={!query.trim()}>
                        <SendIcon />
                        <span>Send</span>
                      </button>
                    )}
                  </form>
                </>
              )}
              {chatMode === 'ecommerce' && (
                <>
                  {ecomError && <div className="inline-error-banner">{ecomError}</div>}

                  <div className="chat-window">
                    {ecomChatHistory.length === 0 && (
                      <div className="empty-state">
                        <BrandMark size={44} />
                        <h3>Ask your first marketplace question</h3>
                        <p>Try "Which brand has cheapest jeans" or "Brand with most variety in jeans "</p>
                      </div>
                    )}

                    {ecomChatHistory.map((msg, index) => {
                      const isLast = index === ecomChatHistory.length - 1;
                      const isTyping = msg.sender === 'bot' && msg.text === '' && ecomLoading && isLast;
                      const rowKey = msg.id ?? index;
                      const cols = msg.columns || (msg.rows && msg.rows[0] ? Object.keys(msg.rows[0]) : []);

                      return (
                        <div key={rowKey} className={`message-row ${msg.sender === 'bot' ? 'row-bot' : 'row-user'}`}>
                          {msg.sender === 'bot' && (
                            <div className="msg-avatar avatar-bot"><BrandMark size={18} /></div>
                          )}

                          <div className="message-col">
                            <div className={`message-bubble ${msg.sender === 'bot' ? 'bot-bubble' : 'user-bubble'}`}>
                              {isTyping ? (
                                <TypingDots />
                              ) : (
                                <div className="message-content">
                                  <ReactMarkdown>{msg.text}</ReactMarkdown>
                                </div>
                              )}

                              {msg.sender === 'bot' && msg.sql && (
                                <div className="ecom-sql-block">
                                  <button
                                    type="button"
                                    className="ecom-sql-toggle"
                                    onClick={() => toggleSqlExpand(rowKey)}
                                  >
                                    {expandedSql[rowKey] ? '▾ Hide SQL' : '▸ Show SQL'}
                                  </button>

                                  {(!adminStatus) && expandedSql[rowKey] && (
                                    <p className="text-color-red">Sql is limited to admins Only</p>
                                  )}

                                  {(adminStatus) && expandedSql[rowKey] && (
                                    <>
                                      {msg.explanation && <p className="ecom-explanation">{msg.explanation}</p>}
                                      <pre className="ecom-sql-code">{msg.sql}</pre>

                                      {(() => {
                                        // 1. DEDUPLICATION LOGIC: Filter out identical rows before rendering
                                        const uniqueRows = [];
                                        const seen = new Set();
                                        for (const row of (msg.rows || [])) {
                                          const rowStr = JSON.stringify(row);
                                          if (!seen.has(rowStr)) {
                                            seen.add(rowStr);
                                            uniqueRows.push(row);
                                          }
                                        }

                                        return (
                                          <>
                                            {uniqueRows.length > 0 && (
                                              <div className="ecom-table-wrap">
                                                <table className="users-table ecom-table">
                                                  <thead>
                                                    <tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr>
                                                  </thead>
                                                  <tbody>
                                                    {uniqueRows.slice(0, 20).map((row, i) => (
                                                      <tr key={i}>
                                                        {cols.map((c) => {
                                                          const cellValue = row[c];
                                                          const isUrl = String(c).toLowerCase().includes('url') && typeof cellValue === 'string' && cellValue.startsWith('http');

                                                          return (
                                                            <td key={c}>
                                                              {isUrl ? (
                                                                <a
                                                                  href={cellValue}
                                                                  target="_blank"
                                                                  rel="noopener noreferrer"
                                                                  style={{ color: 'var(--accent-cyan)', textDecoration: 'underline' }}
                                                                >
                                                                  View Link
                                                                </a>
                                                              ) : (
                                                                formatCellValue(c, cellValue, 'PKR') ?? '—'
                                                              )}
                                                            </td>
                                                          );
                                                        })}
                                                      </tr>
                                                    ))}
                                                  </tbody>
                                                </table>
                                              </div>
                                            )}

                                            {(() => {
                                              const chartInfo = getChartData(cols, uniqueRows);
                                              if (!chartInfo) return null;

                                              // 3. SMART SUPPRESSION: Check if the X-axis labels are all identical
                                              const uniqueLabels = new Set(uniqueRows.map(r => r[chartInfo.labelCol]));
                                              // If there is only 1 unique label (e.g., all "Paul Lopez"), hide the chart
                                              if (uniqueLabels.size <= 1) return null;

                                              // Also keep your original brand check as an extra safety measure
                                              if (cols.includes('brand')) {
                                                const uniqueBrands = new Set(uniqueRows.map(r => r.brand));
                                                if (uniqueBrands.size <= 1) return null;
                                              }

                                              // 2. OVERFLOW PREVENTION: Limit the chart to 8 bars max
                                              const chartDataToRender = uniqueRows.slice(0, 8);
                                              const maxVal = Math.max(1, ...chartDataToRender.map((r) => Number(r[chartInfo.valueCol]) || 0));

                                              return (
                                                <div className="chart-card" style={{ marginTop: 14, padding: 16 }}>
                                                  <div className="chart-card-header">
                                                    <h3 style={{ fontSize: '0.85rem' }}>
                                                      {chartInfo.valueCol} by {chartInfo.labelCol}
                                                    </h3>
                                                  </div>
                                                  <div className="chart-bars">
                                                    {chartDataToRender.map((row, i) => {
                                                      const val = Number(row[chartInfo.valueCol]) || 0;
                                                      return (
                                                        <div className="chart-bar-col" key={i}>
                                                          <div className="chart-bar-track">
                                                            <div
                                                              className="chart-bar-fill chart-bar-fill-active"
                                                              style={{ height: `${Math.max(4, (val / maxVal) * 100)}%` }}
                                                              title={`${row[chartInfo.labelCol]}: ${val}`}
                                                            ></div>
                                                          </div>
                                                          <span className="chart-bar-label">
                                                            {String(row[chartInfo.labelCol]).slice(0, 10)}
                                                          </span>
                                                        </div>
                                                      );
                                                    })}
                                                  </div>
                                                </div>
                                              );
                                            })()}
                                          </>
                                        );
                                      })()}
                                    </>
                                  )}
                                </div>
                              )}
                            </div>

                            {!isTyping && (
                              <div className={`message-meta ${msg.sender === 'bot' ? 'meta-bot' : 'meta-user'}`}>
                                <span className="msg-time">{formatTime(msg.timestamp)}</span>
                                {msg.text && (
                                  <div className="msg-feedback">
                                    <button
                                      onClick={() => handleCopy(msg.text, `ecom-${rowKey}`)}
                                      className={`meta-btn icon-btn ${copiedMessageId === `ecom-${rowKey}` ? 'meta-btn-copied' : ''}`}
                                      title="Copy message"
                                    >
                                      {copiedMessageId === `ecom-${rowKey}` ? <CheckIcon /> : <CopyIcon />}
                                    </button>
                                    {msg.sender === 'bot' && (
                                      <>
                                        <button
                                          onClick={() => handleEcomFeedback(rowKey, 'up')}
                                          className={`meta-btn icon-btn ${msg.feedback === 'up' ? 'meta-btn-active-up' : ''}`}
                                          title="Good answer"
                                        >
                                          <ThumbsUpIcon />
                                        </button>
                                        <button
                                          onClick={() => handleEcomFeedback(rowKey, 'down')}
                                          className={`meta-btn icon-btn ${msg.feedback === 'down' ? 'meta-btn-active-down' : ''}`}
                                          title="Needs work"
                                        >
                                          <ThumbsDownIcon />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {msg.sender === 'user' && (
                            <div className="msg-avatar avatar-user">{initial}</div>
                          )}
                        </div>
                      );
                    })}
                    <div ref={ecomMessagesEndRef} />
                  </div>

                  <form onSubmit={handleEcomChat} className="chat-form">
                    <input
                      ref={inputRef}
                      type="text"
                      placeholder="Ask about products, pricing, or fits of other brands..."
                      value={ecomQuery}
                      onChange={(e) => setEcomQuery(e.target.value)}
                    />
                    {ecomIsRecording ? (
                      <div className={`mic-recording-controls ${ecomIsPaused ? 'is-paused' : ''}`}>
                        <button
                          type="button"
                          className="mic-action-btn mic-cancel-btn"
                          onClick={handleEcomMicCancel}
                          title="Cancel recording"
                        >
                          <MicCancelIcon />
                        </button>
                        <button
                          type="button"
                          className="mic-action-btn mic-pause-btn"
                          onClick={handleEcomMicPauseToggle}
                          title={ecomIsPaused ? 'Resume recording' : 'Pause recording'}
                        >
                          {ecomIsPaused ? <MicResumeIcon /> : <MicPauseIcon />}
                        </button>
                        <button
                          type="button"
                          className="mic-action-btn mic-confirm-btn"
                          onClick={handleEcomMicConfirm}
                          title="Stop & transcribe"
                        >
                          <CheckIcon />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="mic-btn"
                        onClick={startEcomRecording}
                        disabled={ecomTranscribing}
                        title={ecomTranscribing ? 'Transcribing…' : 'Dictate your question'}
                      >
                        {ecomTranscribing ? <span className="mic-spinner" /> : <MicIcon />}
                      </button>
                    )}
                    {ecomLoading ? (
                      <button type="button" className="stop-btn" onClick={handleStopEcomGenerating}>
                        <StopIcon />
                        <span>Stop</span>
                      </button>
                    ) : (
                      <button type="submit" disabled={!ecomQuery.trim()}>
                        <SendIcon />
                        <span>Send</span>
                      </button>
                    )}
                  </form>
                </>
              )}
              {chatMode === 'local' && (
                <>
                  {localError && <div className="inline-error-banner">{localError}</div>}

                  <div className="chat-window">
                    {localChatHistory.length === 0 && (
                      <div className="empty-state">
                        <BrandMark size={44} />
                        <h3>Ask your first local database question</h3>
                        <p>Try "What was total revenue last month?" or "Top 5 best-selling products"</p>
                      </div>
                    )}

                    {localChatHistory.map((msg, index) => {
                      const isLast = index === localChatHistory.length - 1;
                      const isTyping = msg.sender === 'bot' && msg.text === '' && localLoading && isLast;
                      const rowKey = msg.id ?? index;
                      const cols = msg.columns || (msg.rows && msg.rows[0] ? Object.keys(msg.rows[0]) : []);
                      return (
                        <div key={rowKey} className={`message-row ${msg.sender === 'bot' ? 'row-bot' : 'row-user'}`}>
                          {msg.sender === 'bot' && (
                            <div className="msg-avatar avatar-bot"><BrandMark size={18} /></div>
                          )}
                          <div className="message-col">
                            <div className={`message-bubble ${msg.sender === 'bot' ? 'bot-bubble' : 'user-bubble'}`}>
                              {isTyping ? (
                                <TypingDots />
                              ) : (
                                <div className="message-content"><ReactMarkdown>{msg.text}</ReactMarkdown></div>
                              )}

                              {msg.sender === 'bot' && msg.sql && (
                                <div className="ecom-sql-block">
                                  <button
                                    type="button"
                                    className="ecom-sql-toggle"
                                    onClick={() => toggleSqlExpand(rowKey)}
                                  >
                                    {expandedSql[rowKey] ? '▾ Hide SQL' : '▸ Show SQL'}
                                  </button>
                                  {(!adminStatus) && expandedSql[rowKey] && (
                                    <p className='text-color-red'>Sql is limited to admins Only</p>)}
                                  {(adminStatus) && expandedSql[rowKey] && (
                                    <>
                                      {msg.explanation && <p className="ecom-explanation">{msg.explanation}</p>}
                                      <pre className="ecom-sql-code">{msg.sql}</pre>
                                      {msg.rows && msg.rows.length > 0 && (
                                        <div className="ecom-table-wrap">
                                          <table className="users-table ecom-table">
                                            <thead>
                                              <tr>{cols.map((c) => <th key={c}>{c}</th>)}</tr>
                                            </thead>
                                            <tbody>
                                              {msg.rows.slice(0, 20).map((row, i) => (
                                                <tr key={i}>
                                                  {cols.map((c) => {
                                                    const cellValue = row[c];
                                                    // NEW LOGIC: Check if it's a URL
                                                    const isUrl = String(c).toLowerCase().includes('url') && typeof cellValue === 'string' && cellValue.startsWith('http');

                                                    return (
                                                      <td key={c}>
                                                        {isUrl ? (
                                                          <a
                                                            href={cellValue}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            style={{ color: 'var(--accent-cyan)', textDecoration: 'underline' }}
                                                          >
                                                            View Link
                                                          </a>
                                                        ) : (
                                                          formatCellValue(c, cellValue, 'PKR') ?? '—'
                                                        )}
                                                      </td>
                                                    );
                                                  })}
                                                </tr>
                                              ))}
                                            </tbody>
                                          </table>
                                        </div>
                                      )}

                                      {(() => {
                                        const chartInfo = getChartData(cols, msg.rows);
                                        if (!chartInfo) return null;

                                        // NEW LOGIC: Check if all chart labels are identical. 
                                        // If every row has the same label for the X-axis, skip rendering the chart.
                                        const uniqueLabels = new Set(msg.rows.map(r => r[chartInfo.labelCol]));
                                        if (uniqueLabels.size <= 1) return null;

                                        // Limit to a maximum of 5 bars
                                        const chartDataToRender = msg.rows.slice(0, 5);
                                        const maxVal = Math.max(1, ...chartDataToRender.map((r) => Number(r[chartInfo.valueCol]) || 0));

                                        return (
                                          <div className="chart-card" style={{ marginTop: 14, padding: 16 }}>
                                            <div className="chart-card-header">
                                              <h3 style={{ fontSize: '0.85rem' }}>
                                                {chartInfo.valueCol} by {chartInfo.labelCol}
                                              </h3>
                                            </div>
                                            <div className="chart-bars">
                                              {chartDataToRender.map((row, i) => {
                                                const val = Number(row[chartInfo.valueCol]) || 0;
                                                return (
                                                  <div className="chart-bar-col" key={i}>
                                                    <div className="chart-bar-track">
                                                      <div
                                                        className="chart-bar-fill chart-bar-fill-active"
                                                        style={{ height: `${Math.max(4, (val / maxVal) * 100)}%` }}
                                                        title={`${row[chartInfo.labelCol]}: ${val}`}
                                                      ></div>
                                                    </div>
                                                    <span className="chart-bar-label">
                                                      {String(row[chartInfo.labelCol]).slice(0, 10)}
                                                    </span>
                                                  </div>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        );
                                      })()}
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                            {!isTyping && (
                              <div className={`message-meta ${msg.sender === 'bot' ? 'meta-bot' : 'meta-user'}`}>
                                <span className="msg-time">{formatTime(msg.timestamp)}</span>
                                {msg.text && (
                                  <div className="msg-feedback">
                                    <button
                                      onClick={() => handleCopy(msg.text, `local-${rowKey}`)}
                                      className={`meta-btn icon-btn ${copiedMessageId === `local-${rowKey}` ? 'meta-btn-copied' : ''}`}
                                      title="Copy message"
                                    >
                                      {copiedMessageId === `local-${rowKey}` ? <CheckIcon /> : <CopyIcon />}
                                    </button>
                                    {msg.sender === 'bot' && (
                                      <>
                                        <button
                                          onClick={() => handleLocalFeedback(rowKey, 'up')}
                                          className={`meta-btn icon-btn ${msg.feedback === 'up' ? 'meta-btn-active-up' : ''}`}
                                          title="Good answer"
                                        >
                                          <ThumbsUpIcon />
                                        </button>
                                        <button
                                          onClick={() => handleLocalFeedback(rowKey, 'down')}
                                          className={`meta-btn icon-btn ${msg.feedback === 'down' ? 'meta-btn-active-down' : ''}`}
                                          title="Needs work"
                                        >
                                          <ThumbsDownIcon />
                                        </button>
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                          {msg.sender === 'user' && (
                            <div className="msg-avatar avatar-user">{initial}</div>
                          )}
                        </div>
                      );
                    })}
                    <div ref={localMessagesEndRef} />
                  </div>

                  <form onSubmit={handleLocalChat} className="chat-form">
                    <input
                      ref={inputRef}
                      type="text"
                      placeholder="Ask about local revenue, orders, products…"
                      value={localQuery}
                      onChange={(e) => setLocalQuery(e.target.value)}
                    />
                    {localIsRecording ? (
                      <div className={`mic-recording-controls ${localIsPaused ? 'is-paused' : ''}`}>
                        <button
                          type="button"
                          className="mic-action-btn mic-cancel-btn"
                          onClick={handleLocalMicCancel}
                          title="Cancel recording"
                        >
                          <MicCancelIcon />
                        </button>
                        <button
                          type="button"
                          className="mic-action-btn mic-pause-btn"
                          onClick={handleLocalMicPauseToggle}
                          title={localIsPaused ? 'Resume recording' : 'Pause recording'}
                        >
                          {localIsPaused ? <MicResumeIcon /> : <MicPauseIcon />}
                        </button>
                        <button
                          type="button"
                          className="mic-action-btn mic-confirm-btn"
                          onClick={handleLocalMicConfirm}
                          title="Stop & transcribe"
                        >
                          <CheckIcon />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="mic-btn"
                        onClick={startLocalRecording}
                        disabled={localTranscribing}
                        title={localTranscribing ? 'Transcribing…' : 'Dictate your question'}
                      >
                        {localTranscribing ? <span className="mic-spinner" /> : <MicIcon />}
                      </button>
                    )}
                    {localLoading ? (
                      <button type="button" className="stop-btn" onClick={handleStopLocalGenerating}>
                        <StopIcon />
                        <span>Stop</span>
                      </button>
                    ) : (
                      <button type="submit" disabled={!localQuery.trim()}>
                        <SendIcon />
                        <span>Send</span>
                      </button>
                    )}
                  </form>
                </>
              )}
            </>
          )
        ) : view === 'salestrends' ? (
          <>
            <header className="view-header">
              <div>
                <h1><span className="header-icon"><AnalyticsRailIcon /></span>Sales Trends</h1>
                <p className="view-subtitle">
                  {isAdmin ? 'Revenue, orders, and product performance' : 'Order volume, popular products, and signups — company-wide'}
                </p>
              </div>
            </header>

            <div className="analytics-window">
              {trendsLoading && <p className="loading-text">Loading trends…</p>}

              {isAdmin ? (
                <>
                  <div className="chart-card">
                    <div className="chart-card-header">
                      <h3>Revenue & orders — last 12 months</h3>
                      <span className="chart-card-sub">
                        {salesTrends?.monthly?.length
                          ? `${formatMoney(salesTrends.monthly.reduce((a, m) => a + Number(m.revenue), 0))} total`
                          : ''}
                      </span>
                    </div>
                    <RevenueTrendChart data={salesTrends?.monthly} />
                  </div>

                  <div className="chart-card">
                    <div className="chart-card-header">
                      <h3>Top 5 products by revenue</h3>
                    </div>
                    <TopProductsBars products={salesTrends?.top_products} />
                  </div>

                  {salesTrends?.new_customers?.length > 0 && (
                    <div className="chart-card">
                      <div className="chart-card-header">
                        <h3>New customers — last 12 months</h3>
                      </div>
                      <div className="chart-bars">
                        {(() => {
                          const max = Math.max(1, ...salesTrends.new_customers.map((d) => d.new_customers));
                          return salesTrends.new_customers.map((d, i) => (
                            <div className="chart-bar-col" key={i}>
                              <div className="chart-bar-track">
                                <div
                                  className="chart-bar-fill chart-bar-fill-active"
                                  style={{ height: `${Math.max(4, (d.new_customers / max) * 100)}%` }}
                                  title={`${d.month}: ${d.new_customers}`}
                                ></div>
                              </div>
                              <span className="chart-bar-label">{d.month.slice(5)}</span>
                            </div>
                          ));
                        })()}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <div className="chart-card">
                    <div className="chart-card-header">
                      <h3>Orders — last 12 months</h3>
                      <span className="chart-card-sub">
                        {trendsSummary?.monthly?.length
                          ? `${trendsSummary.monthly.reduce((a, m) => a + Number(m.order_count), 0)} total orders`
                          : ''}
                      </span>
                    </div>
                    {trendsSummary?.monthly?.length ? (
                      <div className="chart-bars">
                        {(() => {
                          const max = Math.max(1, ...trendsSummary.monthly.map((d) => d.order_count));
                          return trendsSummary.monthly.map((d, i) => (
                            <div className="chart-bar-col" key={i}>
                              <div className="chart-bar-track">
                                <div
                                  className="chart-bar-fill chart-bar-fill-active"
                                  style={{ height: `${Math.max(4, (d.order_count / max) * 100)}%` }}
                                  title={`${d.month}: ${d.order_count} orders`}
                                ></div>
                              </div>
                              <span className="chart-bar-label">{d.month.slice(5)}</span>
                            </div>
                          ));
                        })()}
                      </div>
                    ) : (
                      <p className="empty-text">Not enough order history yet.</p>
                    )}
                  </div>

                  <div className="chart-card">
                    <div className="chart-card-header">
                      <h3>Top 5 products by units sold</h3>
                    </div>
                    {trendsSummary?.top_products?.length ? (
                      <div className="hbar-list">
                        {(() => {
                          const maxUnits = Math.max(...trendsSummary.top_products.map((p) => p.units_sold));
                          return trendsSummary.top_products.map((p, i) => (
                            <div className="hbar-row" key={i}>
                              <span className="hbar-label" title={p.name}>{p.name}</span>
                              <div className="hbar-track">
                                <div className="hbar-fill" style={{ width: `${Math.max(4, (p.units_sold / maxUnits) * 100)}%` }}></div>
                              </div>
                              <span className="hbar-value">{p.units_sold} units</span>
                            </div>
                          ));
                        })()}
                      </div>
                    ) : (
                      <p className="empty-text">No product sales yet.</p>
                    )}
                  </div>

                  {trendsSummary?.new_customers?.length > 0 && (
                    <div className="chart-card">
                      <div className="chart-card-header">
                        <h3>New customers — last 12 months</h3>
                      </div>
                      <div className="chart-bars">
                        {(() => {
                          const max = Math.max(1, ...trendsSummary.new_customers.map((d) => d.new_customers));
                          return trendsSummary.new_customers.map((d, i) => (
                            <div className="chart-bar-col" key={i}>
                              <div className="chart-bar-track">
                                <div
                                  className="chart-bar-fill chart-bar-fill-active"
                                  style={{ height: `${Math.max(4, (d.new_customers / max) * 100)}%` }}
                                  title={`${d.month}: ${d.new_customers}`}
                                ></div>
                              </div>
                              <span className="chart-bar-label">{d.month.slice(5)}</span>
                            </div>
                          ));
                        })()}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </>
        ) : view === 'sessions' ? (
          <>
            <header className="view-header">
              <div>
                <h1>Active sessions</h1>
                <p className="view-subtitle">Devices currently logged into your account</p>
              </div>
            </header>
            <div className="analytics-window">
              <div className="chart-card">
                {sessions.length === 0 ? (
                  <p className="empty-text">No active sessions found.</p>
                ) : (
                  sessions.map((s) => (
                    <div key={s.id} className="session-row">
                      <div className="session-info">
                        <span className="session-device">{s.device_info || 'Unknown device'}</span>
                        <span className="session-meta">{s.ip_address || 'unknown IP'} · last active {formatDateTime(s.last_active)}</span>
                      </div>
                      <button className="pill-btn pill-delete" onClick={() => handleRevokeSession(s.id)}>Revoke</button>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        ) : view === 'user-chats' ? (
          <>
            <header className="view-header">
              <div>
                <h1>Chat history · {adminViewUser?.email}</h1>
                <p className="view-subtitle">
                  Read-only admin view — this doesn't log you in as this user
                </p>
              </div>
              <div className="header-actions">
                <button className="export-csv-btn" onClick={() => setView('analytics')}>← Back to analytics</button>
              </div>
            </header>

            <div className="analytics-window">
              <div className="chart-card">
                {adminConvosLoading ? (
                  <p className="loading-text">Loading conversations…</p>
                ) : adminUserConvos.length === 0 ? (
                  <p className="empty-text">This user has no conversations yet.</p>
                ) : (
                  <div className="admin-chat-viewer">
                    <div className="admin-chat-viewer-list">
                      {adminUserConvos.map((c) => (
                        <div
                          key={c.id}
                          className={`convo-item ${adminUserConvoId === c.id ? 'convo-item-active' : ''}`}
                          onClick={() => selectAdminUserConvo(c.id)}
                        >
                          <span className="convo-item-title">{c.title}</span>
                        </div>
                      ))}
                    </div>

                    <div className="admin-chat-viewer-messages">
                      {!adminUserConvoId ? (
                        <p className="empty-text">Select a conversation on the left to view its messages.</p>
                      ) : adminUserMessages.length === 0 ? (
                        <p className="empty-text">No messages in this conversation.</p>
                      ) : (
                        adminUserMessages.map((msg) => (
                          <div key={msg.id} className={`message-row ${msg.sender === 'bot' ? 'row-bot' : 'row-user'}`}>
                            {msg.sender === 'bot' && (
                              <div className="msg-avatar avatar-bot"><BrandMark size={18} /></div>
                            )}
                            <div className="message-col">
                              <div className={`message-bubble ${msg.sender === 'bot' ? 'bot-bubble' : 'user-bubble'}`}>
                                <div className="message-content"><ReactMarkdown>{msg.text}</ReactMarkdown></div>
                                {msg.sender === 'bot' && msg.citations && msg.citations.length > 0 && (
                                  <div className="citations-row">
                                    {msg.citations.map((c, i) => (
                                      <button
                                        key={i}
                                        type="button"
                                        className="citation-pill citation-pill-clickable"
                                        title={`Open ${c.source}, page ${c.page}`}
                                        onClick={() => handleOpenCitation(c.source, c.page)}
                                      >
                                        📄 {c.source}{c.page ? ` · p.${c.page}` : ''}
                                      </button>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <div className={`message-meta ${msg.sender === 'bot' ? 'meta-bot' : 'meta-user'}`}>
                                <span className="msg-time">{formatTime(msg.timestamp)}</span>
                              </div>
                            </div>
                            {msg.sender === 'user' && (
                              <div className="msg-avatar avatar-user">
                                {(adminViewUser?.email || 'U').trim().charAt(0).toUpperCase()}
                              </div>
                            )}
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
                <p className="admin-readonly-banner">🔒 Viewed as admin — this access is recorded in the audit log</p>
              </div>
            </div>
          </>
        ) : view === 'analytics' ? (
          <>
            <header className="view-header">
              <div>
                <h1><span className="header-icon"><AnalyticsRailIcon /></span>Analytics</h1>
                <p className="view-subtitle">Usage overview across GlobalTech Policy Assistant</p>
              </div>
            </header>

            <div className="analytics-window">
              {adminLoading && <p className="loading-text">Loading analytics…</p>}

              {stats && (
                <div className="stats-grid">
                  <div className="stat-card">
                    <span className="stat-value">{stats.total_users}</span>
                    <span className="stat-label">Total users</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-value">{stats.approved_users}</span>
                    <span className="stat-label">Approved</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-value">{stats.pending_users}</span>
                    <span className="stat-label">Pending</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-value">{stats.total_questions}</span>
                    <span className="stat-label">Questions asked</span>
                  </div>
                </div>
              )}

              <div className="chart-card">
                <div className="chart-card-header">
                  <h3>Chats — last 14 days</h3>
                  <span className="chart-card-sub">{dailyStats.reduce((a, d) => a + d.count, 0)} total</span>
                </div>
                {dailyStats.length > 0 ? (
                  <div className="chart-bars">
                    {dailyStats.map((d, i) => (
                      <div className="chart-bar-col" key={i}>
                        <div className="chart-bar-track">
                          <div
                            className={`chart-bar-fill ${d.count > 0 ? 'chart-bar-fill-active' : ''}`}
                            style={{ height: `${d.count > 0 ? Math.max(6, (d.count / maxDaily) * 100) : 3}%` }}
                            title={`${d.date}: ${d.count} chats`}
                          ></div>
                        </div>
                        <span className="chart-bar-label">{d.date}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="empty-text">No chat activity yet.</p>
                )}
              </div>

              {stats && (
                <div className="chart-card">
                  <div className="chart-card-header">
                    <h3>Engine split</h3>
                  </div>
                  <DonutWithLegend
                    centerLabel="requests"
                    segments={[
                      { label: 'Local', value: stats.engine_split.local, color: 'var(--accent-cyan)' },
                      { label: 'Cloud', value: stats.engine_split.cloud, color: 'var(--accent-indigo)' },
                    ]}
                  />
                </div>
              )}

              {stats && (
                <div className="chart-card">
                  <div className="chart-card-header">
                    <h3>Answer quality (feedback)</h3>
                  </div>
                  <DonutWithLegend
                    centerLabel="responses"
                    segments={[
                      { label: '👍 Helpful', value: stats.feedback.up, color: 'var(--success)' },
                      { label: '👎 Needs work', value: stats.feedback.down, color: 'var(--danger)' },
                    ]}
                  />
                </div>
              )}
            </div>
          </>
        ) : view === 'auditlog' ? (
          <>
            <header className="view-header">
              <div>
                <h1><span className="header-icon"><AuditLogIcon /></span>Audit Log</h1>
                <p className="view-subtitle">User accounts and a complete trail of admin actions</p>
              </div>
            </header>

            <div className="analytics-window">
              {adminLoading && <p className="loading-text">Loading…</p>}

              <section className="admin-section">
                <h2 className="admin-section-title">Users</h2>
                <div className="chart-card">
                  <div className="chart-card-header">
                    <h3>Pending approval ({pendingUsers.length})</h3>
                  </div>
                  {pendingUsers.length === 0 ? (
                    <p className="empty-text">No pending signups.</p>
                  ) : (
                    <div className="admin-list">
                      {pendingUsers.map((u) => (
                        <div key={u.id} className="admin-row">
                          <span className="admin-row-email">{u.email}</span>
                          <div className="admin-row-actions">
                            <button onClick={() => handleApprove(u.id, u.email)} className="pill-btn pill-approve">Approve</button>
                            <button onClick={() => handleReject(u.id, u.email)} className="pill-btn pill-reject">Reject</button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="chart-card" style={{ marginTop: 20 }}>
                  <div className="chart-card-header">
                    <h3>All users ({allUsers.length})</h3>
                  </div>
                  <table className="users-table">
                    <thead>
                      <tr>
                        <th>Email</th>
                        <th>Status</th>
                        <th>Role</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {allUsers.map((u) => (
                        <tr key={u.id}>
                          <td>{u.email}</td>
                          <td>
                            <span className={`role-tag ${u.is_admin ? 'role-admin' : u.is_approved ? 'role-approved' : 'role-pending'}`}>
                              {u.is_admin ? 'Admin' : u.is_approved ? 'Approved' : 'Pending'}
                            </span>
                          </td>
                          <td>{u.is_admin ? 'Admin' : 'Member'}</td>
                          <td className="table-actions">
                            <button onClick={() => openUserChats(u)} className="pill-btn pill-view">
                              <EyeIcon /> View chats
                            </button>
                            {!u.is_admin && (
                              <button onClick={() => handlePromote(u.id, u.email)} className="pill-btn pill-promote">Promote</button>
                            )}
                            <button onClick={() => handleDeleteUser(u.id, u.email)} className="pill-btn pill-delete">Delete</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="admin-section">
                <h2 className="admin-section-title">Activity Log</h2>

                <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                  <div className="stat-card">
                    <span className="stat-value">{auditLog.length}</span>
                    <span className="stat-label">Total actions</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-value">
                      {auditLog.filter((a) => { const d = asUtcDate(a.timestamp); return d && Date.now() - d.getTime() < 24 * 60 * 60 * 1000; }).length}
                    </span>
                    <span className="stat-label">Last 24 hours</span>
                  </div>
                  <div className="stat-card">
                    <span className="stat-value">{new Set(auditLog.map((a) => a.actor_email)).size}</span>
                    <span className="stat-label">Active admins</span>
                  </div>
                </div>

                <div className="chart-card">
                  <div className="chart-card-header">
                    <h3>Recent activity</h3>
                    <select
                      value={auditActionFilter}
                      onChange={(e) => setAuditActionFilter(e.target.value)}
                      className="engine-select"
                      style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                    >
                      <option value="all">All actions</option>
                      {[...new Set(auditLog.map((a) => a.action))].map((action) => (
                        <option key={action} value={action}>{action.replace(/_/g, ' ')}</option>
                      ))}
                    </select>
                  </div>

                  <div className="doc-search-wrap">
                    <SearchIcon />
                    <input
                      type="text"
                      className="doc-search-input"
                      placeholder="Search by admin or user email…"
                      value={auditSearchTerm}
                      onChange={(e) => setAuditSearchTerm(e.target.value)}
                    />
                    {auditSearchTerm && (
                      <button className="convo-search-clear" onClick={() => setAuditSearchTerm('')} type="button">×</button>
                    )}
                  </div>

                  {(() => {
                    const filtered = auditLog.filter((a) => {
                      const matchesAction = auditActionFilter === 'all' || a.action === auditActionFilter;
                      const term = auditSearchTerm.trim().toLowerCase();
                      const matchesSearch = !term || `${a.actor_email} ${a.target_email || ''}`.toLowerCase().includes(term);
                      return matchesAction && matchesSearch;
                    });

                    if (auditLog.length === 0) return <p className="empty-text">No admin actions recorded yet.</p>;
                    if (filtered.length === 0) return <p className="empty-text">No actions match your filters.</p>;

                    return (
                      <div className="audit-log-list">
                        {filtered.map((a) => {
                          const style = getAuditStyle(a.action);
                          return (
                            <div key={a.id} className="audit-log-item">
                              <span className="audit-log-icon" style={{ background: style.bg, color: style.color }}>{style.icon}</span>
                              <div className="audit-log-body">
                                <div className="audit-log-main">
                                  <span className="audit-log-actor">{a.actor_email}</span>
                                  <span className="audit-log-action-text" style={{ color: style.color, background: style.bg }}>
                                    {a.action.replace(/_/g, ' ')}
                                  </span>
                                  {a.target_email && <span className="audit-log-target">{a.target_email}</span>}
                                </div>
                                <span className="audit-log-time">{formatDateTime(a.timestamp)}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </section>
            </div>
          </>
        ) : (
          <>
            <header className="view-header">
              <div>
                <h1><span className="header-icon"><DashboardIcon /></span>Admin Dashboard</h1>
                <p className="view-subtitle">Manage content, browse the database, and review agent activity across GlobalTech Policy Assistant</p>
              </div>
              <div className="header-actions">
                <button className="export-csv-btn" onClick={handleExportCsv}>⭳ Export CSV</button>
              </div>
            </header>

            <div className="admin-dash-tabs admin-dash-tabs-sticky">
              <button className={`admin-dash-tab ${adminSection === 'content' ? 'admin-dash-tab-active' : ''}`} onClick={() => scrollToAdminSection('content')}>
                Content
              </button>
              <button className={`admin-dash-tab ${adminSection === 'database' ? 'admin-dash-tab-active' : ''}`} onClick={() => scrollToAdminSection('database')}>
                Database
              </button>
              <button className={`admin-dash-tab ${adminSection === 'sqllog' ? 'admin-dash-tab-active' : ''}`} onClick={() => scrollToAdminSection('sqllog')}>
                SQL Query Log
              </button>

            </div>

            <div className="analytics-window">
              {adminLoading && <p className="loading-text">Loading analytics…</p>}

              <section id="admin-section-content" className="admin-section">
                <h2 className="admin-section-title">Content</h2>
                <>
                  <div className="chart-card">
                    <div className="chart-card-header">
                      <h3>Upload policy document</h3>
                      <span className="chart-card-sub">PDF only</span>
                    </div>
                    <p className="empty-text" style={{ marginBottom: 14 }}>
                      Add a new policy PDF to the knowledge base. It's chunked and embedded immediately, so the assistant can start citing it right away.
                    </p>
                    <div
                      className={`policy-dropzone ${uploadDragActive ? 'policy-dropzone-active' : ''} ${uploadFile ? 'policy-dropzone-filled' : ''}`}
                      onDragEnter={handleUploadDragEnter}
                      onDragOver={handleUploadDragOver}
                      onDragLeave={handleUploadDragLeave}
                      onDrop={handleUploadDrop}
                      onClick={() => fileInputRef.current?.click()}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          fileInputRef.current?.click();
                        }
                      }}
                    >
                      <input
                        id="policy-pdf-input"
                        ref={fileInputRef}
                        type="file"
                        accept="application/pdf"
                        onChange={(e) => handleUploadFileSelected(e.target.files?.[0] || null)}
                        style={{ display: 'none' }}
                      />

                      {uploadFile ? (
                        <>
                          <span className="policy-dropzone-file-icon"><FilePdfIcon /></span>
                          <span className="policy-dropzone-filename">{uploadFile.name}</span>
                          <span className="policy-dropzone-filesize">
                            {(uploadFile.size / 1024 / 1024).toFixed(2)} MB
                          </span>
                          <button
                            type="button"
                            className="policy-dropzone-change-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              setUploadFile(null);
                              if (fileInputRef.current) fileInputRef.current.value = '';
                            }}
                          >
                            Choose a different file
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="policy-dropzone-icon"><UploadCloudIcon /></span>
                          <span className="policy-dropzone-title">
                            {uploadDragActive ? 'Drop it here' : 'Drag & drop a PDF here'}
                          </span>
                          <span className="policy-dropzone-sub">or click to browse · PDF only</span>
                        </>
                      )}
                    </div>

                    <button
                      className="pill-btn pill-approve"
                      style={{ marginTop: 14 }}
                      onClick={handleUploadPolicyPdf}
                      disabled={!uploadFile || uploading}
                    >
                      {uploading ? 'Uploading…' : 'Upload & ingest'}
                    </button>
                  </div>

                  <div className="chart-card" style={{ marginTop: 20 }}>
                    <div className="chart-card-header">
                      <h3>Ingested policy documents ({policyDocuments.length})</h3>
                    </div>
                    <p className="empty-text" style={{ marginBottom: 14 }}>
                      Every PDF currently searchable by the assistant. Deleting one removes its chunks
                      from the knowledge base immediately — the assistant can no longer cite it.
                    </p>

                    {policyDocuments.length > 0 && (
                      <div className="doc-search-wrap">
                        <SearchIcon />
                        <input
                          type="text"
                          className="doc-search-input"
                          placeholder="Search documents by name…"
                          value={docSearchTerm}
                          onChange={(e) => setDocSearchTerm(e.target.value)}
                        />
                        {docSearchTerm && (
                          <button
                            className="convo-search-clear"
                            onClick={() => setDocSearchTerm('')}
                            title="Clear search"
                            type="button"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    )}

                    {policyDocuments.length === 0 ? (
                      <p className="empty-text">No policy documents uploaded yet.</p>
                    ) : sortedPolicyDocuments.length === 0 ? (
                      <p className="empty-text">No documents match “{docSearchTerm}”.</p>
                    ) : (
                      <div className="doc-table-wrap">
                        <table className="users-table doc-table">
                          <thead>
                            <tr>
                              <th
                                className={`sortable-th ${docSortKey === 'filename' ? 'sortable-th-active' : ''}`}
                                onClick={() => handleDocSort('filename')}
                              >
                                Name{docSortKey === 'filename' && (docSortDir === 'asc' ? ' ▲' : ' ▼')}
                              </th>
                              <th
                                className={`sortable-th ${docSortKey === 'chunks' ? 'sortable-th-active' : ''}`}
                                onClick={() => handleDocSort('chunks')}
                              >
                                Chunks{docSortKey === 'chunks' && (docSortDir === 'asc' ? ' ▲' : ' ▼')}
                              </th>
                              <th
                                className={`sortable-th ${docSortKey === 'uploaded_at' ? 'sortable-th-active' : ''}`}
                                onClick={() => handleDocSort('uploaded_at')}
                              >
                                Date{docSortKey === 'uploaded_at' && (docSortDir === 'asc' ? ' ▲' : ' ▼')}
                              </th>
                              <th>Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {sortedPolicyDocuments.map((d) => (
                              <tr key={d.id}>
                                <td>
                                  <span className="doc-file-badge">PDF</span>
                                  <span className="doc-filename-cell" onClick={() => handleOpenCitation(d.filename)} style={{ cursor: 'pointer', textDecoration: 'underline dotted' }} title={`Open ${d.filename}`}>{d.filename}</span>
                                </td>
                                <td>{d.chunks || '?'}</td>
                                <td>{formatDateTime(d.uploaded_at)}</td>
                                <td className="table-actions">
                                  <button
                                    onClick={() => handleDeletePolicyDocument(d.id, d.filename)}
                                    className="doc-delete-btn"
                                    title={`Delete ${d.filename}`}
                                  >
                                    <TrashIcon />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              </section>

              <section id="admin-section-database" className="admin-section">
                <h2 className="admin-section-title">Database</h2>
                <>
                  <div className="chart-card" style={{ marginBottom: 20 }}>
                    <div className="chart-card-header">
                      <h3>Bulk import from Excel</h3>
                      <span className="chart-card-sub">.xlsx · one sheet per table</span>
                    </div>
                    <p className="empty-text" style={{ marginBottom: 14 }}>
                      Upload a workbook with sheets named <code>categories</code>, <code>products</code>,{' '}
                      <code>customers</code>, <code>orders</code>, <code>order_items</code>, and/or{' '}
                      <code>reviews</code>. Choose how each present sheet is applied below, then its Redis
                      cache is refreshed afterward either way.
                    </p>

                    <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
                      <label
                        className={`db-table-pill ${excelImportMode === 'replace' ? 'db-table-pill-active' : ''}`}
                        style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <input
                          type="radio"
                          name="excel-import-mode"
                          value="replace"
                          checked={excelImportMode === 'replace'}
                          onChange={() => setExcelImportMode('replace')}
                          style={{ display: 'none' }}
                        />
                        Replace existing data
                      </label>
                      <label
                        className={`db-table-pill ${excelImportMode === 'append' ? 'db-table-pill-active' : ''}`}
                        style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                      >
                        <input
                          type="radio"
                          name="excel-import-mode"
                          value="append"
                          checked={excelImportMode === 'append'}
                          onChange={() => setExcelImportMode('append')}
                          style={{ display: 'none' }}
                        />
                        Append new rows only
                      </label>
                    </div>

                    <p className="empty-text" style={{ marginBottom: 14 }}>
                      {excelImportMode === 'replace' ? (
                        <>For every sheet present, that table's existing rows are deleted and the sheet's rows
                          are inserted in their place. This is destructive — there's no undo.</>
                      ) : (
                        <>For every sheet present, the sheet's rows are inserted alongside whatever is already
                          in that table — nothing existing is deleted or modified. Note: row IDs are always
                          reassigned on insert, so only append sheets whose foreign-key references (e.g.
                          order_items → orders/products) are self-consistent within this same upload.</>
                      )}
                    </p>

                    <div
                      className={`policy-dropzone ${excelDragActive ? 'policy-dropzone-active' : ''} ${excelFile ? 'policy-dropzone-filled' : ''}`}
                      onDragEnter={handleExcelDragEnter}
                      onDragOver={handleExcelDragOver}
                      onDragLeave={handleExcelDragLeave}
                      onDrop={handleExcelDrop}
                      onClick={() => excelFileInputRef.current?.click()}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          excelFileInputRef.current?.click();
                        }
                      }}
                    >
                      <input
                        id="ecommerce-excel-input"
                        ref={excelFileInputRef}
                        type="file"
                        accept=".xlsx,.xlsm"
                        onChange={(e) => handleExcelFileSelected(e.target.files?.[0] || null)}
                        style={{ display: 'none' }}
                      />

                      {excelFile ? (
                        <>
                          <span className="policy-dropzone-file-icon"><FileExcelIcon /></span>
                          <span className="policy-dropzone-filename">{excelFile.name}</span>
                          <span className="policy-dropzone-filesize">
                            {(excelFile.size / 1024 / 1024).toFixed(2)} MB
                          </span>
                          <button
                            type="button"
                            className="policy-dropzone-change-btn"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExcelFile(null);
                              if (excelFileInputRef.current) excelFileInputRef.current.value = '';
                            }}
                          >
                            Choose a different file
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="policy-dropzone-icon"><UploadCloudIcon /></span>
                          <span className="policy-dropzone-title">
                            {excelDragActive ? 'Drop it here' : 'Drag & drop an .xlsx file here'}
                          </span>
                          <span className="policy-dropzone-sub">or click to browse · .xlsx / .xlsm only</span>
                        </>
                      )}
                    </div>

                    <button
                      className={excelImportMode === 'append' ? 'pill-btn pill-approve' : 'pill-btn pill-reject'}
                      style={{ marginTop: 14 }}
                      onClick={handleImportExcel}
                      disabled={!excelFile || excelUploading}
                    >
                      {excelUploading
                        ? (excelImportMode === 'append' ? 'Adding…' : 'Importing…')
                        : (excelImportMode === 'append' ? 'Add rows from file' : 'Delete old data & import')}
                    </button>
                  </div>

                  <div className="chart-card">
                    <div className="chart-card-header">
                      <h3>Database Browser</h3>
                      <span className="chart-card-sub">{dbTotal} row{dbTotal === 1 ? '' : 's'}</span>
                    </div>
                    <p className="empty-text" style={{ marginBottom: 14 }}>
                      Browse and edit the live e-commerce data directly. Changes here are immediate and not reversible.
                    </p>

                    <div className="db-table-picker">
                      {dbTables.map((t) => (
                        <button
                          key={t.key}
                          className={`db-table-pill ${activeDbTable === t.key ? 'db-table-pill-active' : ''}`}
                          onClick={() => handleSelectDbTable(t.key)}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    <div className="db-toolbar">
                      <div className="doc-search-wrap" style={{ marginBottom: 0 }}>
                        <SearchIcon />
                        <input
                          type="text"
                          className="doc-search-input"
                          placeholder={`Search ${dbTables.find((t) => t.key === activeDbTable)?.label.toLowerCase() || ''}…`}
                          value={dbSearch}
                          onChange={(e) => setDbSearch(e.target.value)}
                          onKeyDown={(e) => { if (e.key === 'Enter') handleDbSearchSubmit(); }}
                        />
                        {dbSearch && (
                          <button className="convo-search-clear" onClick={clearDbSearch} type="button">×</button>
                        )}
                      </div>
                      <button className="pill-btn pill-approve" onClick={() => openDbRowForm('add')}>+ Add row</button>
                    </div>

                    {dbLoading ? (
                      <p className="loading-text">Loading…</p>
                    ) : dbRows.length === 0 ? (
                      <p className="empty-text">No rows found{dbSearch ? ` for "${dbSearch}"` : ''}.</p>
                    ) : (
                      <>
                        <div className="doc-table-wrap">
                          <table className="users-table doc-table">
                            <thead>
                              <tr>
                                {(dbTables.find((t) => t.key === activeDbTable)?.columns || []).map((col) => (
                                  <th
                                    key={col}
                                    className={`sortable-th ${dbSortBy === col ? 'sortable-th-active' : ''}`}
                                    onClick={() => handleDbSort(col)}
                                  >
                                    {col.replace(/_/g, ' ')}{dbSortBy === col && (dbSortDir === 'asc' ? ' ▲' : ' ▼')}
                                  </th>
                                ))}
                                <th>Actions</th>
                              </tr>
                            </thead>
                            <tbody>
                              {dbRows.map((row) => (
                                <tr key={row.id}>
                                  {(dbTables.find((t) => t.key === activeDbTable)?.columns || []).map((col) => (
                                    <td key={col} title={String(row[col] ?? '')}>
                                      {formatCellValue(col, row[col]) ?? <span style={{ color: 'var(--text-muted)' }}>—</span>}
                                    </td>
                                  ))}
                                  <td className="table-actions">
                                    {activeDbTable === 'customers' && (
                                      <button className="convo-icon-btn" title="View details" onClick={() => openCustomerDetail(row)}>
                                        <EyeIcon />
                                      </button>
                                    )}
                                    {activeDbTable === 'products' && (
                                      <button className="convo-icon-btn" title="View details" onClick={() => openProductDetail(row)}>
                                        <EyeIcon />
                                      </button>
                                    )}
                                    <button className="convo-icon-btn" title="Edit" onClick={() => openDbRowForm('edit', row)}>✎</button>
                                    <button className="doc-delete-btn" title="Delete" onClick={() => handleDeleteDbRow(row)}>
                                      <TrashIcon />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <div className="db-pagination">
                          <button className="pill-btn" disabled={dbPage <= 1} onClick={() => handleDbPageChange(dbPage - 1)}>← Prev</button>
                          <span className="db-pagination-label">Page {dbPage} of {dbTotalPages}</span>
                          <button className="pill-btn" disabled={dbPage >= dbTotalPages} onClick={() => handleDbPageChange(dbPage + 1)}>Next →</button>
                        </div>
                      </>
                    )}
                  </div>
                </>
              </section>

              <section id="admin-section-sqllog" className="admin-section">
                <h2 className="admin-section-title">SQL Query Log</h2>
                <div className="chart-card">
                  <div className="chart-card-header">
                    <h3>SQL query log · E-commerce agent</h3>
                    <select
                      value={ecomQueryLogFilter}
                      onChange={(e) => handleQueryLogFilterChange(e.target.value)}
                      className="engine-select"
                      style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                    >
                      <option value="all">All</option>
                      <option value="success">Success</option>
                      <option value="rejected">Rejected</option>
                      <option value="error">Error</option>
                    </select>
                  </div>
                  <p className="empty-text" style={{ marginBottom: 14 }}>
                    Every text-to-SQL attempt the analytics agent has made — including queries sql_guard
                    rejected and queries that failed to execute — kept for reliability review.
                  </p>
                  {ecomQueryLog.length === 0 ? (
                    <p className="empty-text">No query attempts logged yet.</p>
                  ) : (
                    <div className="query-log-list">
                      {ecomQueryLog.map((q) => (
                        <div key={q.id} className="query-log-row">
                          <div className="query-log-row-main">
                            <span className={`qlog-badge qlog-badge-${q.status}`}>{q.status}</span>
                            <span className="query-log-question">{q.question}</span>
                            <span className="query-log-meta">
                              {q.user_email} · {formatDateTime(q.timestamp)}
                              {q.row_count != null ? ` · ${q.row_count} rows` : ''}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="ecom-sql-toggle"
                            onClick={() => toggleQueryLogExpand(q.id)}
                          >
                            {expandedQueryLog[q.id] ? '▾ Hide details' : '▸ Show details'}
                          </button>
                          {expandedQueryLog[q.id] && (
                            <div className="query-log-details">
                              {q.generated_sql && (
                                <>
                                  <p className="ecom-explanation">Generated SQL</p>
                                  <pre className="ecom-sql-code">{q.generated_sql}</pre>
                                </>
                              )}
                              {q.safe_sql && q.safe_sql !== q.generated_sql && (
                                <>
                                  <p className="ecom-explanation">After sql_guard (what actually ran)</p>
                                  <pre className="ecom-sql-code">{q.safe_sql}</pre>
                                </>
                              )}
                              {q.error_detail && (
                                <p className="query-log-error">⚠ {q.error_detail}</p>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            </div>
          </>
        )}
      </main>
    </div>
  );

}
export default App;