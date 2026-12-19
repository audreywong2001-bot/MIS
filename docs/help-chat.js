const toggle = document.getElementById('help-toggle');
const panel = document.getElementById('help-chat');
const close = document.getElementById('help-close');
const form = document.getElementById('help-form');
const input = document.getElementById('help-question');
const messages = document.getElementById('help-messages');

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
  if (open) input.focus();
  else toggle.focus();
}

function appendMessage(text, speaker) {
  const message = document.createElement('p');
  const name = document.createElement('strong');
  message.className = speaker === 'You' ? 'help-user-message' : 'help-answer';
  name.textContent = speaker;
  message.append(name, document.createTextNode(text));
  messages.append(message);
}

function ask(question, topic) {
  appendMessage(question, 'You');
  appendMessage(
    topic?.answer ?? 'I can help you use the dashboard. Ask about filters, adding or editing records, exporting a CSV, how profit is calculated, or where records are saved.',
    'MIS Help',
  );
  messages.scrollTop = messages.scrollHeight;
}

toggle.addEventListener('click', () => setOpen(panel.hidden));
close.addEventListener('click', () => setOpen(false));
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

