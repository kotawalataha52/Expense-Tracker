import { useState, useRef, useEffect } from "react";
import styles from "./MonthPicker.module.css";

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr",
  "May", "Jun", "Jul", "Aug",
  "Sep", "Oct", "Nov", "Dec",
];

function parseMonth(value) {
  if (!value || !/^\d{4}-\d{2}$/.test(value)) return null;
  const [y, m] = value.split("-").map(Number);
  return { year: y, month: m }; // month 1..12
}

function formatMonthValue(year, month) {
  return `${year}-${String(month).padStart(2, "0")}`;
}

function formatMonthLabel(value) {
  const parsed = parseMonth(value);
  if (!parsed) return "All time";
  return `${MONTH_NAMES[parsed.month - 1]} ${parsed.year}`;
}

export default function MonthPicker({ value, onChange, allowAllTime = true }) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth() + 1;

  const parsed = parseMonth(value);
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parsed?.year ?? currentYear);
  const containerRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const stepMonth = (delta) => {
    const base = parsed || { year: currentYear, month: currentMonth };
    let nextMonth = base.month + delta;
    let nextYear = base.year;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    setViewYear(nextYear);
    onChange(formatMonthValue(nextYear, nextMonth));
  };

  const selectMonth = (mIdx) => {
    onChange(formatMonthValue(viewYear, mIdx + 1));
    setOpen(false);
  };

  const handleToggleOpen = () => {
    if (!open && parsed) {
      setViewYear(parsed.year);
    }
    setOpen((prev) => !prev);
  };

  return (
    <div className={styles.wrapper} ref={containerRef}>
      <div className={styles.controlBar}>
        <button
          type="button"
          className={styles.stepBtn}
          onClick={() => stepMonth(-1)}
          aria-label="Previous month"
          title="Previous month"
        >
          ‹
        </button>

        <button
          type="button"
          className={`${styles.displayBtn} ${value ? styles.activeDisplay : ""}`}
          onClick={handleToggleOpen}
          aria-expanded={open}
        >
          <svg viewBox="0 0 20 20" fill="currentColor" width="15" height="15" className={styles.calIcon}>
            <path fillRule="evenodd" d="M6 2a1 1 0 0 0-1 1v1H4a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-1V3a1 1 0 1 0-2 0v1H7V3a1 1 0 0 0-1-1zm0 5a1 1 0 0 0 0 2h8a1 1 0 1 0 0-2H6z" clipRule="evenodd" />
          </svg>
          <span>{formatMonthLabel(value)}</span>
        </button>

        <button
          type="button"
          className={styles.stepBtn}
          onClick={() => stepMonth(1)}
          aria-label="Next month"
          title="Next month"
        >
          ›
        </button>

        {allowAllTime && value && (
          <button
            type="button"
            className={styles.allBtn}
            onClick={() => {
              onChange("");
              setOpen(false);
            }}
            title="Show all time"
          >
            All
          </button>
        )}
      </div>

      {open && (
        <div className={styles.popover} role="dialog" aria-label="Choose month and year">
          <div className={styles.yearHeader}>
            <button
              type="button"
              className={styles.yearNavBtn}
              onClick={() => setViewYear((y) => y - 1)}
              aria-label="Previous year"
            >
              ‹
            </button>
            <span className={styles.yearLabel}>{viewYear}</span>
            <button
              type="button"
              className={styles.yearNavBtn}
              onClick={() => setViewYear((y) => y + 1)}
              aria-label="Next year"
            >
              ›
            </button>
          </div>

          <div className={styles.monthGrid}>
            {MONTH_NAMES.map((name, idx) => {
              const mNum = idx + 1;
              const isSelected = parsed?.year === viewYear && parsed?.month === mNum;
              const isCurrent = currentYear === viewYear && currentMonth === mNum;
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => selectMonth(idx)}
                  className={`${styles.monthCell} ${isSelected ? styles.monthSelected : ""} ${
                    isCurrent && !isSelected ? styles.monthCurrent : ""
                  }`}
                >
                  {name}
                </button>
              );
            })}
          </div>

          <div className={styles.popoverFooter}>
            {allowAllTime && (
              <button
                type="button"
                className={styles.footerBtn}
                onClick={() => {
                  onChange("");
                  setOpen(false);
                }}
              >
                All time
              </button>
            )}
            <button
              type="button"
              className={styles.footerBtnAccent}
              onClick={() => {
                setViewYear(currentYear);
                onChange(formatMonthValue(currentYear, currentMonth));
                setOpen(false);
              }}
            >
              This month
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
