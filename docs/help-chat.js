const toggle = document.getElementById('help-toggle');
const panel = document.getElementById('help-chat');
const close = document.getElementById('help-close');
const form = document.getElementById('help-form');
const input = document.getElementById('help-question');
const messages = document.getElementById('help-messages');

const historyKey = 'audreywong2001-bot/MIS/help-questions-v1';
const historyToggle = document.getElementById('help-history-toggle');
const historyPanel = document.getElementById('help-history');
const historyList = document.getElementById('help-history-list');
const saveStatus = document.getElementById('help-save-status');
let pending = [];

const topics = [
  {
    label: 'Filter records',
    match: /\b(filter|filters|reset|category|categories|period|month)\b/i,
    answer: 'Choose a reporting month or product category at the top of the dashboard. The figures, charts and records update together. Select Reset filters to see all records again.',
  },
  {
    label: 'Add or edit a record',
    match: /\b(add|create|edit|delete|remove|change|update|enter|record|records)\b/i,
    answer: 'Select Add record to enter monthly totals for a category. To change or remove an existing entry, use Edit or Delete in the Financial records table. Use one record per month and category.',
  },
  {
    label: 'Export CSV',
    match: /\b(csv|export|download|excel|spreadsheet)\b/i,
    answer: 'Set any filters you want, then select Export CSV. The download contains the records shown in the table, with financial amounts in Malaysian ringgit.',
  },
  {
    match: /\b(profit|revenue|expenses|margin|orders|kpi|kpis|figures|chart|charts|insights)\b/i,
    answer: 'Revenue is gross sales. Net profit is revenue minus expenses. Profit margin is net profit divided by revenue, and average order value is revenue divided by orders. The dashboard calculates these from the current selection.',
  },
  {
    match: /\b(save|saved|storage|browser|sync|persist|backup|device)\b/i,
    answer: 'The live MIS saves record edits in this browser. To keep a separate copy of your records, reset the filters and export a CSV.',
  },
];

function setOpen(open) {
  panel.hidden = !open;
  toggle.setAttribute('aria-expanded', String(open));
  if (open) {
    if (historyPanel.hidden) input.focus();
    else document.getElementById('help-history-title').focus();
  } else {
    toggle.focus();
  }
}

function appendMessage(text, speaker) {
  const message = document.createElement('p');
  const name = document.createElement('strong');
  message.className = speaker === 'You' ? 'help-user-message' : 'help-answer';
  name.textContent = speaker;
  message.append(name, document.createTextNode(text));
  messages.append(message);
}

function readQuestions() {
  return JSON.parse(localStorage.getItem(historyKey) ?? '[]');
}

function saveQuestion(question, answer) {
  pending.push({ question, answer, askedAt: new Date().toISOString() });
  try {
    localStorage.setItem(historyKey, JSON.stringify([...readQuestions(), ...pending]));
    pending = [];
  } catch {
    // Keep unsaved questions available in this session and retry on the next question.
  }
  saveStatus.textContent = pending.length ? 'Browser storage is unavailable. Recent questions will last until you reload.' : '';
  saveStatus.hidden = !pending.length;
}

function renderHistory() {
  historyList.replaceChildren();
  let saved;
  try {
    saved = readQuestions();
  } catch {
    saved = [];
    const warning = document.createElement('p');
    warning.textContent = 'Could not load questions from browser storage.';
    historyList.append(warning);
  }
  const entries = [...saved, ...pending].reverse();
  if (!entries.length && !historyList.childElementCount) {
    const empty = document.createElement('p');
    empty.textContent = 'No questions yet. Ask a question or choose a suggested topic in Help chat.';
    historyList.append(empty);
  }
  for (const entry of entries) {
    const item = document.createElement('details');
    const question = document.createElement('summary');
    question.textContent = entry.question;
    const time = document.createElement('time');
    time.dateTime = entry.askedAt;
    time.textContent = new Date(entry.askedAt).toLocaleString();
    const answer = document.createElement('p');
    answer.textContent = entry.answer;
    item.append(question, time, answer);
    historyList.append(item);
  }
}

function showHistory(show) {
  historyPanel.hidden = !show;
  historyToggle.setAttribute('aria-expanded', String(show));
  historyToggle.textContent = show ? 'Back to chat' : 'Questions';
  messages.hidden = show;
  document.getElementById('help-topics').hidden = show;
  form.hidden = show;
  if (show) {
    renderHistory();
    document.getElementById('help-history-title').focus();
  } else {
    input.focus();
  }
}

function ask(question, topic) {
  const answer = topic?.answer ?? 'I can help you use the dashboard. Ask about filters, adding or editing records, exporting a CSV, how profit is calculated, or where records are saved.';
  saveQuestion(question, answer);
  appendMessage(question, 'You');
  appendMessage(answer, 'MIS Help');
  messages.scrollTop = messages.scrollHeight;
}

toggle.addEventListener('click', () => setOpen(panel.hidden));
close.addEventListener('click', () => setOpen(false));
historyToggle.addEventListener('click', () => showHistory(historyPanel.hidden));
document.querySelector('.help-widget').addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden) setOpen(false);
});
form.addEventListener('submit', event => {
  event.preventDefault();
  const question = input.value.trim();
  if (!question) return;
  const priority = [topics[2], topics[4], topics[1], topics[0], topics[3]];
  ask(question, priority.find(topic => topic.match.test(question)));
  input.value = '';
  input.focus();
});
for (const topic of topics.filter(topic => topic.label)) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = topic.label;
  button.addEventListener('click', () => {
    ask(topic.label, topic);
    input.focus();
  });
  document.getElementById('help-topics').append(button);
}

