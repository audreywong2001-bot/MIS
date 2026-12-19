import { request } from './storage.js';
import { workbookSales } from './workbook-sales.js';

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
let previousExchange;
let rememberedName;
const welcome = messages.firstElementChild.cloneNode(true);

const workbookTopic = {
  label: 'Workbook sales',
  match: /(?=.*\b(?:sales|revenue)\b)(?=.*\b(?:workbook|spreadsheet|annual|yearly|years?|divisions?|districts?|20(?:20|21|22|23)|kuching|sri aman|betong|bintulu|kapit|limbang|samarahan|serian)\b)/i,
};

const dataTopic = {
  label: 'Show demo data',
  match: /\b(?:show|list|display|view|give|see|fetch)\b.*\b(?:data|records|figures|sales|revenue|expenses|profit|orders|numbers|transactions)\b|\b(?:actual|financial|business|sales)\s+data\b|^\s*(?:data|records|sales|revenue|expenses|profit|orders)\s*[?.!]*$|\b(?:how much|how many|what (?:is|was|are|were))\b.*\b(?:sales|revenue|expenses|profit|orders)\b/i,
};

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
    if (historyPanel.hidden) {
      input.focus();
      messages.scrollTop = messages.scrollHeight;
    }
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

function restoreConversation() {
  try {
    const saved = readQuestions();
    for (const entry of saved) {
      rememberedName = nameFromStatement(entry.question) ?? rememberedName;
      appendMessage(entry.question, 'You');
      appendMessage(entry.answer, 'MIS Help');
    }
    previousExchange = saved.at(-1);
  } catch {
    saveStatus.textContent = 'Could not load the saved conversation from browser storage.';
    saveStatus.hidden = false;
  }
}

function saveQuestion(question, answer) {
  previousExchange = { question, answer, askedAt: new Date().toISOString() };
  pending.push(previousExchange);
  try {
    localStorage.setItem(historyKey, JSON.stringify([...readQuestions(), ...pending]));
    pending = [];
  } catch {
    // Keep unsaved questions available in this session and retry on the next question.
  }
  saveStatus.classList.remove('help-confirmed');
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
  aiSettings.hidden = show;
  if (show) {
    renderHistory();
    document.getElementById('help-history-title').focus();
  } else {
    input.focus();
  }
}

const formatMoney = new Intl.NumberFormat('en-MY', { style: 'currency', currency: 'MYR', currencyDisplay: 'narrowSymbol' });
const formatOrders = new Intl.NumberFormat('en-MY');
const formatMonth = new Intl.DateTimeFormat('en-MY', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const money = cents => formatMoney.format(cents / 100);
const monthLabel = month => formatMonth.format(new Date(month + '-01T00:00:00Z'));

async function dataAnswer() {
  const month = document.getElementById('month').value;
  const category = document.getElementById('category').value;
  const rows = (await request()).filter(row => (!month || row.month === month) && (!category || row.category === category));
  rows.sort((a, b) => a.month.localeCompare(b.month) || a.category.localeCompare(b.category));
  const scope = [month ? monthLabel(month) : 'All months', category || 'All categories'].join(' · ');
  if (!rows.length) return scope + '\nNo financial records match the current filters.';

  const totals = rows.reduce((total, row) => ({
    revenue: total.revenue + row.revenue,
    expenses: total.expenses + row.expenses,
    orders: total.orders + row.orders,
  }), { revenue: 0, expenses: 0, orders: 0 });

  const figures = ({ revenue, expenses, orders }) =>
    'Revenue ' + money(revenue) + ' · Expenses ' + money(expenses) +
    ' · Profit ' + money(revenue - expenses) + ' · Orders ' + formatOrders.format(orders);
  return [
    scope,
    rows.length + (rows.length === 1 ? ' record' : ' records') + '\n' + figures(totals),
    ...rows.map(row => monthLabel(row.month) + ' · ' + row.category + '\n' + figures(row)),
  ].join('\n\n');
}

const workbookPlaces = [...new Set(workbookSales.flatMap(row => [row.Division, row.District]).filter(Boolean))];

function mentionedPlaces(question) {
  const words = ' ' + question.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';
  return workbookPlaces.filter(place => words.includes(' ' + place.toLowerCase() + ' '));
}

function workbookAnswer(year, places = []) {
  const salesFormat = new Intl.NumberFormat('en-MY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const rows = places.length
    ? workbookSales.filter(row => places.includes(row.Division) || places.includes(row.District))
    : workbookSales;
  const lines = rows.map(row => {
    const label = row.Type === 'District'
      ? row.Division + ' · ' + row.District
      : row.Type === 'Division subtotal' ? row.Division + ' subtotal' : 'Grand total';
    const figures = (year ? [year] : ['2020', '2021', '2022', '2023', 'Total'])
      .map(period => period + ' ' + salesFormat.format(Number(row[period])));
    return label + '\n' + figures.join(' · ');
  });
  const scope = places.length ? places.join(', ') : 'All divisions and districts';
  return ['Workbook sales · New Sales Data, Raw Data sheet\n' + scope + ' · ' + (year ?? '2020–2023'), ...lines].join('\n\n');
}

function nameFromStatement(text) {
  return text.match(/^\s*(?:my name is|please call me|call me)\s+([\p{L}\p{M}][\p{L}\p{M} .’'-]{0,78}?)[.!]?\s*$/iu)?.[1]?.trim();
}

function rememberedAnswer(question) {
  const newName = nameFromStatement(question);
  if (newName) {
    rememberedName = newName;
    return 'I’ll remember your name as ' + rememberedName + ' in this browser.';
  }
  if (/^\s*(?:(?:what(?:['’]s| is)|do you (?:know|remember)) my name|who am i)[?.!]*\s*$/i.test(question)) {
    return rememberedName
      ? 'You told me your name is ' + rememberedName + '.'
      : 'You haven’t told me your name yet. Type “My name is” followed by your name, and I’ll remember it here.';
  }
  if (/\bwhat did i (?:ask|say)(?: you)?(?: last| before| previously)?[?.!]*$/i.test(question)) {
    return previousExchange ? 'Your previous question was: ' + previousExchange.question : 'You haven’t asked another question in this browser yet.';
  }
  if (/^\s*(?:please\s+)?(?:repeat(?: your)?(?: last| previous)? answer|repeat (?:that|it)|show (?:that|it) again)[?.!]*\s*$/i.test(question)) {
    return previousExchange?.answer ?? 'There’s no previous answer saved in this browser yet.';
  }
  const year = question.match(/^\s*(?:(?:and|what about|how about|for)\s+)?(202[0-3])[?.!]*\s*$/i)?.[1];
  const wasWorkbookSales = previousExchange?.answer.startsWith('Workbook sales ·');
  if (year && wasWorkbookSales) {
    const previousScope = previousExchange.answer.split('\n')[1]?.split(' · ')[0] ?? '';
    return workbookAnswer(year, mentionedPlaces(previousScope));
  }
}

function asksAboutSalesChange(question) {
  return /\b(?:sales|revenue)\b/i.test(question)
    && /\b(?:why|low(?:er|est)?|high(?:er|est)?|declin\w*|fell|fall\w*|dropp?\w*|decreas\w*|increas\w*|growth|trend)\b/i.test(question);
}

function salesChangeAnswer(question, years, places) {
  const allYears = ['2020', '2021', '2022', '2023'];
  const requestedYear = question.match(/\b20\d{2}\b/g) ?? [];
  if (requestedYear.some(year => !allYears.includes(year))) {
    return 'The sales workbook covers 2020–2023. Choose a year in that range to compare its sales.';
  }
  const divisions = workbookSales.filter(row => row.Type === 'Division subtotal');
  const districts = workbookSales.filter(row => row.Type === 'District');
  const rows = places.length
    ? districts.filter(row => places.includes(row.Division) || places.includes(row.District))
    : workbookSales.filter(row => row.Type === 'Grand total');
  const amount = (row, year) => Math.round(Number(row[year]) * 100);
  const totals = Object.fromEntries(allYears.map(year => [
    year, rows.reduce((total, row) => total + amount(row, year), 0),
  ]));
  const lowest = allYears.reduce((best, year) => totals[year] < totals[best] ? year : best);
  const highest = allYears.reduce((best, year) => totals[year] > totals[best] ? year : best);
  const selected = years.length ? [...years].sort().at(-1) : /\bhigh(?:er|est)?\b/i.test(question) ? highest : lowest;
  const prior = years.length > 1 ? [...years].sort()[0] : allYears[allYears.indexOf(selected) - 1];
  const fmt = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const show = cents => fmt.format(cents / 100);
  const header = 'Workbook sales · ' + (places.length ? places.join(', ') : 'All divisions') + ' · 2020–2023';
  const overview = allYears.map(year => year + ' ' + show(totals[year])).join(' · ');
  const note = 'The workbook shows where sales changed. It does not contain enough information to establish the business cause.';
  if (!prior) return [header, overview, selected + ' sales were ' + show(totals[selected]) + '.', note].join('\n\n');

  const change = totals[selected] - totals[prior];
  const percent = totals[prior] ? ' (' + (Math.abs(change) / totals[prior] * 100).toFixed(1) + '%)' : '';
  const comparison = change
    ? selected + ' sales were ' + show(totals[selected]) + ', ' + show(Math.abs(change))
      + (change < 0 ? ' lower' : ' higher') + percent + ' than ' + prior + '.'
    : selected + ' and ' + prior + ' both recorded ' + show(totals[selected]) + ' in sales.';
  const contributors = (places.length ? rows : divisions)
    .map(row => ({
      label: row.District ? row.Division + ' · ' + row.District : row.Division,
      delta: amount(row, selected) - amount(row, prior),
    }))
    .filter(item => change < 0 ? item.delta < 0 : item.delta > 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 3);
  const detail = contributors.length
    ? (change < 0 ? 'Largest decreases' : 'Largest increases') + '\n' + contributors.map(item =>
      item.label + ' · ' + (item.delta < 0 ? '−' : '+') + show(Math.abs(item.delta))).join('\n')
    : '';
  return [header, overview, comparison, detail, note].filter(Boolean).join('\n\n');
}

async function ask(question, topic) {
  let answer = topic?.answer ?? 'I can help you use the dashboard. Ask for workbook sales or demo data, or ask about filters, adding or editing records, exporting a CSV, how profit is calculated, or where records are saved.';
  appendMessage(question, 'You');
  const remembered = rememberedAnswer(question);
  const places = mentionedPlaces(question);
  const requestedYears = [...new Set(question.match(/\b202[0-3]\b/g) ?? [])];
  const year = requestedYears.length === 1 ? requestedYears[0] : undefined;
  if (remembered !== undefined) {
    answer = remembered;
  } else if (asksAboutSalesChange(question) && !/\bdemo\b|\bsimulated\b/i.test(question)) {
    answer = salesChangeAnswer(question, requestedYears, places);
  } else if (topic === workbookTopic || (places.length && topic !== topics[2])) {
    answer = workbookAnswer(year, places);
  } else if (topic === dataTopic) {
    try {
      answer = 'Simulated dashboard data · Jan–Jun 2026 sample records and any local edits\n\n' + await dataAnswer();
    } catch {
      answer = 'I could not read the financial records. Refresh the dashboard and try again.';
    }
  }
  saveQuestion(question, answer);
  appendMessage(answer, 'MIS Help');
  messages.scrollTop = messages.scrollHeight;
}

function resetConversation() {
  aiRequest?.abort();
  showAIStatus('');
  pending = [];
  previousExchange = undefined;
  rememberedName = undefined;
  messages.replaceChildren(welcome.cloneNode(true));
  messages.scrollTop = 0;
  renderHistory();
  saveStatus.textContent = 'Chat history cleared.';
  saveStatus.classList.add('help-confirmed');
  saveStatus.hidden = false;
}

function clearConversation() {
  if (!window.confirm('Clear all saved questions and answers from this browser?')) return;
  try {
    localStorage.removeItem(historyKey);
  } catch {
    saveStatus.classList.remove('help-confirmed');
    saveStatus.textContent = 'Could not clear chat history. Please try again.';
    saveStatus.hidden = false;
    return;
  }
  resetConversation();
}

const aiSettings = document.getElementById('help-ai-settings');
const aiStatus = document.getElementById('help-ai-status');
const keyForm = document.getElementById('help-ai-key-form');
const keyInput = document.getElementById('help-ai-key');
const forgetKeyButton = document.getElementById('help-ai-forget');
const askAIButton = document.getElementById('help-ai-ask');
let deepseekKey = '';
let aiRequest;

function showAIStatus(text) {
  aiStatus.textContent = text;
  aiStatus.hidden = !text;
}

keyForm.addEventListener('submit', event => {
  event.preventDefault();
  const key = keyInput.value.trim();
  if (!/^sk-[A-Za-z0-9_-]{8,253}$/.test(key)) {
    showAIStatus('Enter a DeepSeek API key in the password field.');
    return;
  }
  aiRequest?.abort();
  deepseekKey = key;
  keyForm.reset();
  aiSettings.open = false;
  askAIButton.disabled = Boolean(aiRequest);
  forgetKeyButton.disabled = false;
  showAIStatus('DeepSeek key ready for this tab. Use Ask AI to send a question.');
  input.focus();
});

forgetKeyButton.addEventListener('click', () => {
  deepseekKey = '';
  aiRequest?.abort();
  keyForm.reset();
  askAIButton.disabled = true;
  forgetKeyButton.disabled = true;
  showAIStatus('DeepSeek key forgotten.');
  keyInput.focus();
});

async function askDeepSeek(question) {
  if (!deepseekKey || aiRequest) return;
  const controller = new AbortController();
  aiRequest = controller;
  askAIButton.disabled = true;
  appendMessage(question, 'You');
  messages.scrollTop = messages.scrollHeight;
  showAIStatus('Waiting for DeepSeek…');
  const timeout = setTimeout(() => controller.abort('timeout'), 45_000);
  try {
    let saved = [];
    try { saved = readQuestions(); } catch { /* Chat still works if local history is unavailable. */ }
    const history = [...saved, ...pending].slice(-6).flatMap(entry => [
      { role: 'user', content: entry.question.slice(0, 1500) },
      { role: 'assistant', content: entry.answer.slice(0, 1500) },
    ]);
    const response = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + deepseekKey },
      body: JSON.stringify({
        model: 'deepseek-flash',
        thinking: { type: 'disabled' },
        max_tokens: 1800,
        messages: [
          { role: 'system', content: 'Answer general questions and questions about MIS. Use the provided workbook sales totals for business figures. Do not invent figures or business causes. Use plain text.' },
          ...history,
          { role: 'user', content: JSON.stringify({ question, workbook_sales: workbookSales }) },
        ],
      }),
    });
    if (controller.signal.aborted) return;
    if (!response.ok) {
      const notices = {
        401: 'DeepSeek rejected the key. Enter a valid DeepSeek API key.',
        402: 'DeepSeek reported insufficient API balance.',
        429: 'DeepSeek is rate limiting requests. Try again shortly.',
      };
      showAIStatus(notices[response.status] ?? 'DeepSeek could not answer. Try again shortly.');
      return;
    }
    const result = await response.json();
    if (controller.signal.aborted) return;
    const answer = result.choices?.[0]?.message?.content?.trim();
    if (!answer) {
      showAIStatus('DeepSeek returned no answer. Try asking again.');
      return;
    }
    saveQuestion(question, answer);
    appendMessage(answer, 'MIS Help');
    showAIStatus('');
  } catch {
    if (controller.signal.reason === 'timeout') showAIStatus('DeepSeek took too long. Try again.');
    else if (!controller.signal.aborted) showAIStatus('This browser could not reach DeepSeek directly. Check your connection and try again.');
  } finally {
    clearTimeout(timeout);
    aiRequest = undefined;
    askAIButton.disabled = !deepseekKey;
    messages.scrollTop = messages.scrollHeight;
  }
}

restoreConversation();
document.getElementById('help-clear').addEventListener('click', clearConversation);
window.addEventListener('storage', event => {
  if (event.key === historyKey && event.newValue === null) resetConversation();
});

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
  if (/\bsk-[A-Za-z0-9_-]{8,}\b/.test(question)) {
    showAIStatus('Enter your key in the DeepSeek key field instead of the conversation.');
    input.value = '';
    aiSettings.open = true;
    keyInput.focus();
    return;
  }
  if (event.submitter === askAIButton) askDeepSeek(question);
  else {
    const priority = [topics[2], workbookTopic, dataTopic, topics[4], topics[1], topics[0], topics[3]];
    ask(question, priority.find(topic => topic.match.test(question)));
  }
  input.value = '';
  input.focus();
});
for (const topic of [workbookTopic, dataTopic, ...topics.filter(topic => topic.label)]) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = topic.label;
  button.addEventListener('click', () => {
    ask(topic.label, topic);
    input.focus();
  });
  document.getElementById('help-topics').append(button);
}

