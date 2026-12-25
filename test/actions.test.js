import { test } from "node:test";
import assert from "node:assert/strict";
import { extractActions, findDeadline, toMarkdown, SAMPLE_TEXT } from "../src/actions.js";

// Fixed reference date: 2026-12-25 is a Friday.
const REF = "2026-12-25";
const run = (text) => extractActions(text, { referenceDate: REF });

test("中文負責人：X負責Y，期限：YYYY-MM-DD", () => {
  const { actions } = run("王小明負責整理使用者訪談摘要，期限：2026-12-30");
  assert.equal(actions.length, 1);
  assert.deepEqual(
    { owner: actions[0].owner, task: actions[0].task, deadline: actions[0].deadline },
    { owner: "王小明", task: "整理使用者訪談摘要", deadline: "2026-12-30" },
  );
});

test("中文負責人：請X在週五前完成Y（週五=參考日當天）", () => {
  const { actions } = run("請李小華在週五前完成登入頁測試");
  assert.equal(actions.length, 1);
  assert.equal(actions[0].owner, "李小華");
  assert.equal(actions[0].task, "完成登入頁測試");
  assert.equal(actions[0].deadline, "2026-12-25");
});

test("中文負責人：X要在YYYY年M月D日前提交Y", () => {
  const { actions } = run("陳大文要在 2027年1月5日前提交 API 文件");
  assert.equal(actions[0].owner, "陳大文");
  assert.equal(actions[0].task, "提交 API 文件");
  assert.equal(actions[0].deadline, "2027-01-05");
});

test("英文負責人：Name will … by Friday / TODO: Name to … by Dec 30, 2026", () => {
  const { actions } = run(
    "Bob will prepare the demo slides by Friday\nTODO: Alice to send the onboarding email by Dec 30, 2026",
  );
  assert.equal(actions.length, 2);
  assert.deepEqual([actions[0].owner, actions[0].deadline], ["Bob", "2026-12-25"]);
  assert.deepEqual([actions[1].owner, actions[1].deadline], ["Alice", "2026-12-30"]);
  assert.equal(actions[1].task, "send the onboarding email");
});

test("英文雙字姓名與 next Monday（下個日曆週的週一）", () => {
  const { actions } = run("Alice Smith will review the PR by next Monday");
  assert.equal(actions[0].owner, "Alice Smith");
  assert.equal(actions[0].deadline, "2026-12-28");
});

test("結構化欄位：負責人/待辦/期限 與 Owner/Task/Due", () => {
  const { actions } = run(
    "行動項：負責人：Carol，待辦：更新部署文件，期限：2027/01/06\nOwner: Eve, Task: update changelog, Due: 2027-01-10",
  );
  assert.equal(actions.length, 2);
  assert.deepEqual([actions[0].owner, actions[0].task, actions[0].deadline],
    ["Carol", "更新部署文件", "2027-01-06"]);
  assert.deepEqual([actions[1].owner, actions[1].task, actions[1].deadline],
    ["Eve", "update changelog", "2027-01-10"]);
});

test("@handle 負責人與 tomorrow", () => {
  const { actions } = run("@dave fix the export bug by tomorrow");
  assert.deepEqual([actions[0].owner, actions[0].task, actions[0].deadline],
    ["dave", "fix the export bug", "2026-12-26"]);
});

test("期限格式：絕對日期多種寫法都正規化為 YYYY-MM-DD", () => {
  const cases = [
    ["2026-12-30", "2026-12-30"],
    ["2027/01/06", "2027-01-06"],
    ["2027年1月5日", "2027-01-05"],
    ["12月30日", "2026-12-30"],
    ["12/30", "2026-12-30"],
    ["Dec 30, 2026", "2026-12-30"],
    ["December 30", "2026-12-30"],
  ];
  for (const [input, expected] of cases) {
    assert.equal(findDeadline(input, REF)?.deadline, expected, input);
  }
});

test("期限格式：相對日期（今天/明天/後天/下週一/本週三/today）", () => {
  const cases = [
    ["今天", "2026-12-25"],
    ["明天", "2026-12-26"],
    ["後天", "2026-12-27"],
    ["下週一", "2026-12-28"],
    ["本週三", "2026-12-23"],
    ["today", "2026-12-25"],
    ["tomorrow", "2026-12-26"],
  ];
  for (const [input, expected] of cases) {
    assert.equal(findDeadline(input, REF)?.deadline, expected, input);
  }
});

test("期限邊界：不存在的日期不解析（2026-13-40、2026-02-30）", () => {
  assert.equal(findDeadline("2026-13-40", REF), null);
  assert.equal(findDeadline("2026-02-30", REF), null);
  const { actions } = run("TODO: 寄出報告，期限：2026-13-40");
  assert.equal(actions.length, 1);
  assert.equal(actions[0].deadline, null);
});

test("決議事項：中英決議行萃取，且不變成行動項", () => {
  const { actions, decisions } = run(
    "決議：下週先上線 MVP，付費功能延後到一月。\nDecision: Ship the MVP first, billing comes later.",
  );
  assert.equal(actions.length, 0);
  assert.equal(decisions.length, 2);
  assert.equal(decisions[0].text, "下週先上線 MVP，付費功能延後到一月");
  assert.match(decisions[1].text, /^Ship the MVP first/);
});

test("無行動項：一般討論與帶日期的標題不誤判", () => {
  const { actions, decisions } = run(
    "會議紀錄 2026-12-25 產品週會\n大家討論了行銷預算，氣氛很好。\nWe talked about the roadmap for a while.",
  );
  assert.equal(actions.length, 0);
  assert.equal(decisions.length, 0);
});

test("邊界：空字串、純空白、非字串輸入", () => {
  assert.deepEqual(run(""), { actions: [], decisions: [] });
  assert.deepEqual(run("  \n\n  "), { actions: [], decisions: [] });
  assert.throws(() => extractActions(null), TypeError);
  assert.throws(() => extractActions("x", { referenceDate: "2026-13-01" }), TypeError);
  assert.throws(() => toMarkdown(null), TypeError);
});

test("去重：重複行動項與重複決議只保留第一筆", () => {
  const { actions, decisions } = run(
    [
      "王小明負責整理報告，期限：2026-12-30",
      "王小明負責整理報告，期限：2026-12-30",
      "決議：採用方案 A。",
      "決議：採用方案 A",
    ].join("\n"),
  );
  assert.equal(actions.length, 1);
  assert.equal(decisions.length, 1);
});

test("無負責人但有期限線索的行仍萃取；TODO 無負責人亦可", () => {
  const { actions } = run("12/30 前寄出報告\n- [ ] TODO: 更新文件 by Friday");
  assert.equal(actions.length, 2);
  assert.deepEqual([actions[0].owner, actions[0].task, actions[0].deadline],
    ["", "寄出報告", "2026-12-30"]);
  assert.deepEqual([actions[1].owner, actions[1].task, actions[1].deadline],
    ["", "更新文件", "2026-12-25"]);
});

test("Markdown 輸出：勾選清單、未指派/未定、空清單標示", () => {
  const md = toMarkdown(run("王小明負責整理報告，期限：2026-12-30\n決議：採用方案 A"));
  assert.match(md, /# 會議行動項清單/);
  assert.match(md, /- \[ \] 整理報告（負責人：王小明｜期限：2026-12-30）/);
  assert.match(md, /## 決議事項\n- 採用方案 A/);

  const empty = toMarkdown({ actions: [], decisions: [] });
  assert.match(empty, /## 行動項\n（無）/);
  assert.match(empty, /## 決議事項\n（無）/);

  const en = toMarkdown(
    { actions: [{ owner: "", task: "Send report", deadline: null }], decisions: [] },
    { lang: "en" },
  );
  assert.match(en, /- \[ \] Send report（Owner：Unassigned｜Due：No deadline）/);
});

test("範例資料：SAMPLE_TEXT 萃取 7 個行動項與 2 個決議", () => {
  const { actions, decisions } = run(SAMPLE_TEXT);
  assert.equal(actions.length, 7);
  assert.equal(decisions.length, 2);
  assert.deepEqual(actions.map((a) => a.owner),
    ["王小明", "李小華", "陳大文", "Alice", "Bob", "Carol", "dave"]);
});
