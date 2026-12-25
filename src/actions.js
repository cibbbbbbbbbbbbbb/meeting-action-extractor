// Meeting Action Extractor — pure-function core (zero dependencies).
// Works in the browser (ES module) and in Node (>= 18) for tests.
// No network calls, no storage: input text is only processed in memory.

const MONTHS = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10,
  nov: 11, november: 11, dec: 12, december: 12,
};

// Weekday index: 0 = Sunday ... 6 = Saturday (matches Date#getUTCDay).
const ZH_WEEKDAY = { 日: 0, 天: 0, 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6 };
const EN_WEEKDAY = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3,
  thursday: 4, friday: 5, saturday: 6,
};

function pad(n) {
  return String(n).padStart(2, "0");
}

function toISODate(year, month, day) {
  if (!Number.isInteger(year) || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const d = new Date(Date.UTC(year, month - 1, day));
  // Reject overflow dates such as 2026-02-30 or 2026-13-40.
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return null;
  }
  return `${year}-${pad(month)}-${pad(day)}`;
}

function parseReferenceDate(value) {
  if (value == null) {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  }
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new TypeError("referenceDate is an invalid Date");
    return new Date(Date.UTC(value.getFullYear(), value.getMonth(), value.getDate()));
  }
  if (typeof value === "string") {
    const m = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!m) throw new TypeError("referenceDate string must be YYYY-MM-DD");
    const iso = toISODate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (!iso) throw new TypeError("referenceDate is not a real calendar date");
    return new Date(`${iso}T00:00:00Z`);
  }
  throw new TypeError("referenceDate must be a Date, a YYYY-MM-DD string, or omitted");
}

function addDays(ref, days) {
  const d = new Date(ref.getTime());
  d.setUTCDate(d.getUTCDate() + days);
  return toISODate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

/** Upcoming occurrence of weekday (0-6), including today. */
function upcomingWeekday(ref, weekday) {
  const diff = (weekday - ref.getUTCDay() + 7) % 7;
  return addDays(ref, diff);
}

/** Weekday in the calendar week after the reference week (weeks start Monday). */
function nextWeekWeekday(ref, weekday) {
  const mondayOffset = (ref.getUTCDay() + 6) % 7; // days since this Monday
  const thisMonday = new Date(ref.getTime());
  thisMonday.setUTCDate(thisMonday.getUTCDate() - mondayOffset);
  const targetFromMonday = (weekday + 6) % 7;
  return addDays(thisMonday, 7 + targetFromMonday);
}

/** Weekday in the same calendar week as the reference date (weeks start Monday). */
function thisWeekWeekday(ref, weekday) {
  const mondayOffset = (ref.getUTCDay() + 6) % 7;
  const thisMonday = new Date(ref.getTime());
  thisMonday.setUTCDate(thisMonday.getUTCDate() - mondayOffset);
  const targetFromMonday = (weekday + 6) % 7;
  return addDays(thisMonday, targetFromMonday);
}

/**
 * Find the first deadline mention in a piece of text.
 * Returns { deadline: "YYYY-MM-DD", matched: "<original text>", index } or null.
 * Supported: YYYY-MM-DD, YYYY/MM/DD, YYYY年M月D日, M月D日, MM/DD[/YYYY],
 * "Dec 30, 2026" / "December 30", 今天/明天/後天, today/tomorrow,
 * 週X/星期X (upcoming, incl. today), 本週X/這週X (same week), 下週X (next week),
 * bare English weekday (upcoming, incl. today), "next Monday" (next week).
 * Invalid calendar dates (e.g. 2026-13-40) are ignored.
 */
export function findDeadline(text, referenceDate) {
  if (typeof text !== "string") throw new TypeError("findDeadline: text must be a string");
  const ref = parseReferenceDate(referenceDate);
  const refYear = ref.getUTCFullYear();

  const candidates = [];
  const push = (match, iso) => {
    if (match && iso) candidates.push({ deadline: iso, matched: match[0], index: match.index });
  };

  let m;
  // YYYY-MM-DD or YYYY/MM/DD
  if ((m = text.match(/\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/))) {
    push(m, toISODate(+m[1], +m[2], +m[3]));
  }
  // YYYY年M月D日
  if ((m = text.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/))) {
    push(m, toISODate(+m[1], +m[2], +m[3]));
  }
  // M月D日 (year from reference date)
  if ((m = text.match(/(?<!\d年\s*)(\d{1,2})\s*月\s*(\d{1,2})\s*日/))) {
    push(m, toISODate(refYear, +m[1], +m[2]));
  }
  // Dec 30, 2026 / December 30
  if ((m = text.match(/\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(\d{4}))?\b/i))) {
    push(m, toISODate(m[3] ? +m[3] : refYear, MONTHS[m[1].toLowerCase()], +m[2]));
  }
  // MM/DD or MM/DD/YYYY (documented as month/day)
  if ((m = text.match(/(?<!\d[-/])\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/))) {
    let year = refYear;
    if (m[3]) year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    push(m, toISODate(year, +m[1], +m[2]));
  }
  // Chinese relative days
  if ((m = text.match(/今天|今日/))) push(m, addDays(ref, 0));
  if ((m = text.match(/明天|明日/))) push(m, addDays(ref, 1));
  if ((m = text.match(/後天/))) push(m, addDays(ref, 2));
  // 下週X / 下星期X
  if ((m = text.match(/下(?:週|星期|禮拜)([一二三四五六日天])/))) {
    push(m, nextWeekWeekday(ref, ZH_WEEKDAY[m[1]]));
  }
  // 本週X / 這週X / 本星期X
  if ((m = text.match(/(?:本|這)(?:週|星期|禮拜)([一二三四五六日天])/))) {
    push(m, thisWeekWeekday(ref, ZH_WEEKDAY[m[1]]));
  }
  // Bare 週X / 星期X (not preceded by 下/本/這 — those matched above and start earlier)
  if ((m = text.match(/(?<![下本這])(?:週|星期|禮拜)([一二三四五六日天])/))) {
    push(m, upcomingWeekday(ref, ZH_WEEKDAY[m[1]]));
  }
  // English relative days
  if ((m = text.match(/\btoday\b/i))) push(m, addDays(ref, 0));
  if ((m = text.match(/\btomorrow\b/i))) push(m, addDays(ref, 1));
  // next Monday (next calendar week)
  if ((m = text.match(/\bnext\s+(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)\b/i))) {
    push(m, nextWeekWeekday(ref, EN_WEEKDAY[m[1].toLowerCase()]));
  }
  // Bare English weekday (upcoming, including today); skip one already part of "next X"
  const bare = new RegExp("\\b(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday)\\b", "gi");
  let bm;
  while ((bm = bare.exec(text)) !== null) {
    const before = text.slice(Math.max(0, bm.index - 5), bm.index).toLowerCase();
    if (before.endsWith("next ")) continue;
    push(bm, upcomingWeekday(ref, EN_WEEKDAY[bm[1].toLowerCase()]));
    break;
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.index - b.index || b.matched.length - a.matched.length);
  return candidates[0];
}

const DECISION_RE = /^(?:決議事項|決議|決定事項|決定|結論|共識|Decision|Decided|Agreed|Conclusion)\s*[:：\-—]\s*(.+)$/i;
const ACTION_PREFIX_RE = /^(?:行動項|行動項目|待辦事項|待辦|TODO|Action\s*item|Action)\s*[:：\-—]?\s*(.+)$/i;

// Chinese owner: 2-4 CJK characters. The patterns below anchor the name with a
// following verb / 在 / deadline expression, so regex backtracking splits
// "李小華在週五前…" as 李小華 and "陳大文要在…" as 陳大文 without excluding
// common name characters such as 明 or 天.
// English owner: Capitalized name (1-2 words) or @handle.
const ZH_NAME = "[\\u4e00-\\u9fff]{2,4}";
// A single deadline expression (used to anchor Chinese sentence patterns).
const DEADLINE_EXPR =
  "(?:\\d{4}[-/]\\d{1,2}[-/]\\d{1,2}|\\d{4}\\s*年\\s*\\d{1,2}\\s*月\\s*\\d{1,2}\\s*日?|" +
  "\\d{1,2}\\s*月\\s*\\d{1,2}\\s*日|\\d{1,2}/\\d{1,2}(?:/\\d{2,4})?|" +
  "今天|今日|明天|明日|後天|(?:下|本|這)?(?:週|星期|禮拜)[一二三四五六日天])";
const EN_NAME = "[A-Z][a-z]+(?:\\s+[A-Z][a-z]+)?";

function cleanTask(raw) {
  if (!raw) return "";
  let t = raw.trim();
  // Remove deadline lead-ins left at the edges, e.g. "在 2026-12-30 前" / "by Friday".
  t = t.replace(new RegExp(`^(?:在|於)?\\s*${DEADLINE_EXPR}\\s*(?:前|之前|以前)\\s*[，,]?\\s*`), "");
  t = t.replace(new RegExp(`\\s*[，,]\\s*${DEADLINE_EXPR}\\s*(?:前|之前)\\s*(?:完成|處理)?\\s*$`), "");
  t = t.replace(/\s*(?:，|,)?\s*(?:在|於)?\s*(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日?|\d{1,2}\s*月\s*\d{1,2}\s*日|\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|今天|今日|明天|明日|後天|(?:下|本|這)?(?:週|星期|禮拜)[一二三四五六日天])\s*(?:前|之前|以前)?\s*$/, "");
  t = t.replace(/\s*(?:，|,)?\s*(?:by|before|due(?:\s+on)?|deadline)\s+.*$/i, "");
  t = t.replace(/\s*(?:，|,)?\s*(?:期限|截止(?:日期)?|到期)\s*[:：].*$/, "");
  t = t.replace(/^[：:，,、\-\s]+/, "").replace(/[。．.；;，,\s]+$/, "").trim();
  return t.trim();
}

function cleanOwner(raw) {
  if (!raw) return "";
  return raw.replace(/^@/, "").replace(/[：:，,、\s]+$/, "").trim();
}

/** Parse "owner / task / deadline" out of one action sentence. Returns null if no task. */
function parseActionSentence(sentence, referenceDate) {
  const text = sentence.trim();
  if (!text) return null;
  const found = findDeadline(text, referenceDate);
  const deadline = found ? found.deadline : null;

  let owner = "";
  let task = "";

  // 1) Structured fields, any order: 負責人：X，待辦：Y，期限：Z / Owner: X, Task: Y, Due: Z
  const fieldRe = /(負責人|負責|Owner|Assignee|待辦事項|待辦|任務|Task|期限|截止日期|截止|Due|Deadline)\s*[:：]\s*([^，,；;]+)/gi;
  const fields = {};
  let fm;
  while ((fm = fieldRe.exec(text)) !== null) {
    const key = fm[1].toLowerCase();
    const value = fm[2].trim();
    if (["負責人", "負責", "owner", "assignee"].includes(key)) fields.owner = value;
    else if (["待辦事項", "待辦", "任務", "task"].includes(key)) fields.task = value;
    else fields.deadlineText = value;
  }
  if (fields.owner || fields.task) {
    owner = cleanOwner(fields.owner || "");
    task = cleanTask(fields.task || "");
    if (!task) {
      // Fall back to the text with the field segments removed.
      task = cleanTask(text.replace(fieldRe, " ").replace(/\s+/g, " "));
    }
    if (task) return { owner, task, deadline };
  }

  let m;
  // 2) 由 X 負責/完成 Y / 請 X 在…前完成 Y / X 負責 Y
  if ((m = text.match(new RegExp(`^(?:請|麻煩)?\\s*(?:由\\s*)?(${ZH_NAME})\\s*(?:負責|來負責)\\s*(.+)$`)))) {
    owner = m[1]; task = cleanTask(m[2]);
  } else if ((m = text.match(new RegExp(`^(?:請|麻煩)\\s*(${ZH_NAME})\\s*(?:在|於)\\s*${DEADLINE_EXPR}\\s*(?:前|之前)\\s*(.+)$`))) && found) {
    owner = m[1]; task = cleanTask(m[2]);
  } else if ((m = text.match(new RegExp(`^(?:請|麻煩)\\s*(${ZH_NAME})\\s*${DEADLINE_EXPR}\\s*(?:前|之前)\\s*(.+)$`))) && found) {
    owner = m[1]; task = cleanTask(m[2]);
  } else if ((m = text.match(new RegExp(`^(${ZH_NAME})\\s*(?:要|需要|需|將會|將|會)\\s*(?:在|於)\\s*${DEADLINE_EXPR}\\s*(?:前|之前)\\s*(.+)$`))) && found) {
    owner = m[1]; task = cleanTask(m[2]);
  } else if ((m = text.match(new RegExp(`^(${ZH_NAME})\\s*(?:在|於)\\s*${DEADLINE_EXPR}\\s*(?:前|之前)\\s*(.+)$`))) && found) {
    owner = m[1]; task = cleanTask(m[2]);
  } else if ((m = text.match(new RegExp(`^(${ZH_NAME})\\s*(?:要|需要|需|將會|將|會)\\s*(.+)$`)))) {
    owner = m[1]; task = cleanTask(m[2]);
  } else if ((m = text.match(new RegExp(`^(${ZH_NAME})\\s*[:：]\\s*(.+)$`))) && found) {
    // "王小明：整理會議紀錄，12/30 前" — speaker-style label only counts with a deadline.
    owner = m[1]; task = cleanTask(m[2]);
  } else if ((m = text.match(/^@([\w.\-]+)\s+(.+)$/))) {
    owner = m[1]; task = cleanTask(m[2]);
  } else if ((m = text.match(new RegExp(`^(${EN_NAME})\\s+(?:will|to|should|must|needs?\\s+to|is\\s+responsible\\s+for)\\s+(.+)$`)))) {
    owner = m[1]; task = cleanTask(m[2]);
  } else if ((m = text.match(new RegExp(`^(${EN_NAME})\\s*[-—:]\\s*(.+)$`))) && found) {
    owner = m[1]; task = cleanTask(m[2]);
  } else {
    task = cleanTask(text);
  }

  if (!task) return null;
  // A bare sentence with no owner, no deadline and no action marker is not an action item;
  // the caller decides via `marked`. We still return it so marked lines keep their task.
  return { owner: cleanOwner(owner), task, deadline };
}

/**
 * Extract action items and decisions from meeting notes / transcript text.
 * @param {string} text - Chinese and/or English notes, one item per line ideally.
 * @param {{referenceDate?: Date|string}} [options] - anchor for relative deadlines
 *   (今天/明天/週五/tomorrow/Friday...). Defaults to today.
 * @returns {{actions: Array<{owner:string, task:string, deadline:string|null, raw:string, line:number}>,
 *            decisions: Array<{text:string, raw:string, line:number}>}}
 * Duplicate actions (same owner + task + deadline, case/space-insensitive) are removed,
 * keeping the first occurrence. Duplicate decisions are removed the same way.
 */
export function extractActions(text, options = {}) {
  if (typeof text !== "string") throw new TypeError("extractActions: text must be a string");
  const referenceDate = options ? options.referenceDate : undefined;
  parseReferenceDate(referenceDate); // validate early, even for empty input

  const actions = [];
  const decisions = [];
  const seenActions = new Set();
  const seenDecisions = new Set();

  const lines = text.split(/\r?\n/);
  lines.forEach((rawLine, i) => {
    const lineNo = i + 1;
    // Strip list bullets / numbering: -, *, •, 1. , 1) , [ ] , - [ ]
    const line = rawLine
      .replace(/^\s*(?:[-*•·]\s*)?(?:\[[ xX]\]\s*)?/, "")
      .replace(/^\s*\d+\s*[.)、]\s*/, "")
      .trim();
    if (!line) return;

    const decisionMatch = line.match(DECISION_RE);
    if (decisionMatch) {
      const decisionText = decisionMatch[1].replace(/[。．.；;\s]+$/, "").trim();
      const key = decisionText.toLowerCase().replace(/\s+/g, " ");
      if (decisionText && !seenDecisions.has(key)) {
        seenDecisions.add(key);
        decisions.push({ text: decisionText, raw: rawLine.trim(), line: lineNo });
      }
      return;
    }

    const prefixMatch = line.match(ACTION_PREFIX_RE);
    const marked = Boolean(prefixMatch);
    const sentence = marked ? prefixMatch[1] : line;
    const parsed = parseActionSentence(sentence, referenceDate);
    if (!parsed) return;

    // Unmarked lines only count when they carry an owner, or a deadline with an
    // explicit cue (前/期限/by/due…), so headers like "會議紀錄 2026-12-25" and
    // ordinary discussion sentences are not turned into tasks.
    const hasDeadlineCue = /(?:前|之前|期限|截止|到期|\bby\b|\bbefore\b|\bdue\b|\bdeadline\b)/i.test(sentence);
    if (!marked && !parsed.owner && !(parsed.deadline && hasDeadlineCue)) return;
    if (!marked && !parsed.owner && parsed.task.length < 2) return;

    const key = [parsed.owner, parsed.task, parsed.deadline || ""]
      .join("|").toLowerCase().replace(/\s+/g, " ");
    if (seenActions.has(key)) return;
    seenActions.add(key);
    actions.push({ ...parsed, raw: rawLine.trim(), line: lineNo });
  });

  return { actions, decisions };
}

/**
 * Render an extractActions() result as a Markdown checklist.
 * Missing owner/deadline are shown as 未指派 / 未定 (zh) — pass lang:"en" for
 * Unassigned / No deadline. Empty sections render an explicit "(無)" / "(none)".
 */
export function toMarkdown(result, options = {}) {
  if (!result || !Array.isArray(result.actions) || !Array.isArray(result.decisions)) {
    throw new TypeError("toMarkdown: result must be { actions: [], decisions: [] }");
  }
  const lang = options && options.lang === "en" ? "en" : "zh";
  const title = (options && options.title) || (lang === "en" ? "Meeting Action Items" : "會議行動項清單");
  const t = lang === "en"
    ? { actions: "Action Items", decisions: "Decisions", owner: "Owner", due: "Due", unassigned: "Unassigned", noDeadline: "No deadline", none: "(none)" }
    : { actions: "行動項", decisions: "決議事項", owner: "負責人", due: "期限", unassigned: "未指派", noDeadline: "未定", none: "（無）" };

  const out = [`# ${title}`, "", `## ${t.actions}`];
  if (result.actions.length === 0) {
    out.push(t.none);
  } else {
    for (const a of result.actions) {
      out.push(`- [ ] ${a.task}（${t.owner}：${a.owner || t.unassigned}｜${t.due}：${a.deadline || t.noDeadline}）`);
    }
  }
  out.push("", `## ${t.decisions}`);
  if (result.decisions.length === 0) {
    out.push(t.none);
  } else {
    for (const d of result.decisions) out.push(`- ${d.text}`);
  }
  return out.join("\n") + "\n";
}

export const SAMPLE_TEXT = [
  "會議紀錄 2026-12-25 產品週會",
  "決議：下週先上線 MVP，付費功能延後到一月。",
  "Decision: Ship the MVP first, billing comes later.",
  "王小明負責整理使用者訪談摘要，期限：2026-12-30",
  "請李小華在週五前完成登入頁測試",
  "陳大文要在 2027年1月5日前提交 API 文件",
  "TODO: Alice to send the onboarding email by Dec 30, 2026",
  "Bob will prepare the demo slides by Friday",
  "行動項：負責人：Carol，待辦：更新部署文件，期限：2027/01/06",
  "@dave fix the export bug by tomorrow",
  "大家討論了行銷預算，氣氛很好。",
].join("\n");
