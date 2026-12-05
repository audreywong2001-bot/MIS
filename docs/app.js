import { request } from './storage.js';

const byId = id => document.getElementById(id);
const monthFilter = byId('month');
const categoryFilter = byId('category');
const editor = byId('editor');
const form = byId('record-form');
const number = new Intl.NumberFormat('en-MY');
const currency = new Intl.NumberFormat('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('en-MY', { month: 'short', year: 'numeric', timeZone: 'UTC' });
const money = cents => (cents < 0 ? '−' : '') + 'RM ' + currency.format(Math.abs(cents) / 100);
const monthName = month => date.format(new Date(month + '-01T00:00:00Z'));
let records = [];
let selected = [];
let editingId = null;

function element(tag, value = '', className = '') {
  const item = document.createElement(tag);
  item.textContent = value;
  item.className = className;
  return item;
}

function filterOptions(select, values, all, label = value => value) {
  const previous = select.value;
  select.replaceChildren(new Option(all, ''), ...values.map(value => new Option(label(value), value)));
  if (values.includes(previous)) select.value = previous;
}

function syncFilters() {
  const months = [...new Set(records.map(row => row.month))].sort();
  const categories = [...new Set(records.map(row => row.category))].sort((a, b) => a.localeCompare(b));
  filterOptions(monthFilter, months, 'All months', monthName);
  filterOptions(categoryFilter, categories, 'All categories');
  byId('category-options').replaceChildren(...categories.map(value => new Option(value)));
}

function totals(rows) {
  const result = { revenue: 0, expenses: 0, orders: 0 };
  for (const row of rows) {
    result.revenue += row.revenue;
    result.expenses += row.expenses;
    result.orders += row.orders;
  }
  result.profit = result.revenue - result.expenses;
  return result;
}

function groups(rows, field) {
  const buckets = new Map();
  for (const row of rows) {
    if (!buckets.has(row[field])) buckets.set(row[field], []);
    buckets.get(row[field]).push(row);
  }
  return Array.from(buckets, ([label, entries]) => ({ label, ...totals(entries) }));
}

function plot(container, months) {
  if (!months.length) {
    container.replaceChildren(element('p', 'No records match these filters.', 'empty'));
    return;
  }
  const keys = ['revenue', 'expenses', 'profit'];
  const values = months.flatMap(row => keys.map(key => row[key]));
  const max = Math.max(1, ...values);
  const min = Math.min(0, ...values);
  const range = max - min;
  const zero = 100 * max / range;
  const chart = element('div', '', 'plot');
  chart.style.setProperty('--zero', zero + '%');
  chart.style.setProperty('--months', months.length);
  const axis = element('div', '', 'axis');
  for (const value of [max, (max + min) / 2, min]) axis.append(element('span', money(value)));
  const bars = element('div', '', 'bar-groups');
  for (const row of months) {
    const group = element('div', '', 'bar-group');
    for (const key of keys) {
      const bar = element('div', '', 'bar ' + key);
      bar.style.top = 100 * (max - Math.max(0, row[key])) / range + '%';
      bar.style.height = 100 * Math.abs(row[key]) / range + '%';
      bar.title = monthName(row.label) + ' · ' + key + ' · ' + money(row[key]);
      bar.setAttribute('aria-label', bar.title);
      bar.setAttribute('role', 'img');
      bar.tabIndex = 0;
      group.append(bar);
    }
    group.append(element('span', monthName(row.label), 'bar-label'));
    bars.append(group);
  }
  chart.append(axis, bars);
  container.replaceChildren(chart);
}

function horizontal(container, rows, total, shares = false) {
  if (!selected.length) {
    container.replaceChildren(element('p', 'No records match these filters.', 'empty'));
    return;
  }
  container.replaceChildren(...rows.map(([label, value, style]) => {
    const item = element('div', '', 'horizontal-row');
    const top = element('div', '', 'horizontal-label');
    const percentage = total ? value / total * 100 : 0;
    top.append(element('span', label), element('strong', money(value) + (shares ? ' · ' + percentage.toFixed(1) + '%' : '')));
    const track = element('div', '', 'track');
    const fill = element('div', '', 'fill ' + style);
    fill.style.width = percentage + '%';
    track.append(fill);
    item.append(top, track);
    return item;
  }));
}

function renderRows() {
  byId('count').textContent = selected.length + (selected.length === 1 ? ' record' : ' records');
  const rows = byId('rows');
  rows.replaceChildren();
  if (!selected.length) {
    const cell = rows.insertRow().insertCell();
    cell.colSpan = 7;
    cell.textContent = 'No financial records match these filters.';
    return;
  }
  for (const entry of selected) {
    const row = rows.insertRow();
    const profit = entry.revenue - entry.expenses;
    const values = [monthName(entry.month), entry.category, money(entry.revenue), money(entry.expenses), money(profit), number.format(entry.orders)];
    values.forEach((value, index) => {
      const cell = row.insertCell();
      cell.textContent = value;
      if (index === 4) cell.className = profit < 0 ? 'negative' : 'positive';
    });
    const actions = row.insertCell();
    const wrapper = element('div', '', 'row-actions');
    const edit = element('button', 'Edit', 'quiet');
    const remove = element('button', 'Delete', 'quiet danger');
    const context = ' ' + entry.category + ', ' + monthName(entry.month);
    edit.setAttribute('aria-label', 'Edit' + context);
    remove.setAttribute('aria-label', 'Delete' + context);
    edit.onclick = () => openEditor(entry);
    remove.onclick = () => deleteEntry(entry, remove);
    wrapper.append(edit, remove);
    actions.append(wrapper);
  }
}

function render() {
  selected = records.filter(row => (!monthFilter.value || row.month === monthFilter.value)
    && (!categoryFilter.value || row.category === categoryFilter.value));
  const summary = totals(selected);
  const margin = summary.revenue ? (summary.profit / summary.revenue * 100).toFixed(1) + '%' : '—';
  for (const key of ['revenue', 'expenses', 'profit']) byId(key).textContent = money(summary[key]);
  byId('profit').className = summary.profit < 0 ? 'negative' : '';
  byId('orders').textContent = number.format(summary.orders);
  byId('margin').textContent = margin + ' profit margin';
  byId('aov').textContent = (summary.orders ? money(summary.revenue / summary.orders) : '—') + ' average order value';
  byId('export').disabled = !selected.length;
  const months = groups(selected, 'month').sort((a, b) => a.label.localeCompare(b.label));
  const categories = groups(selected, 'category').sort((a, b) => b.revenue - a.revenue || a.label.localeCompare(b.label));
  byId('trend-period').textContent = months.length > 1
    ? monthName(months[0].label) + ' – ' + monthName(months.at(-1).label)
    : months.length ? monthName(months[0].label) : 'Selected reporting period';
  plot(byId('trend'), months);
  horizontal(byId('category-chart'), categories.map(row => [row.label, row.revenue, 'revenue']), summary.revenue, true);
  horizontal(byId('comparison'), [['Revenue', summary.revenue, 'revenue'], ['Expenses', summary.expenses, 'expenses']], Math.max(summary.revenue, summary.expenses));
  const best = [...months].sort((a, b) => b.profit - a.profit)[0];
  const insights = best ? [
    ['Highest-profit month', monthName(best.label) + ' · ' + money(best.profit)],
    ['Highest-revenue category', categories[0].label + ' · ' + money(categories[0].revenue)],
    [summary.profit < 0 ? 'Net loss' : 'Net profit', money(summary.profit) + ' · ' + margin + ' margin'],
  ] : [['No insights available', 'Select filters with financial records.']];
  byId('insight-list').replaceChildren(...insights.map(([label, value]) => {
    const item = element('li');
    item.append(element('span', label), element('strong', value));
    return item;
  }));
  renderRows();
}

function refresh(message = '') {
  syncFilters();
  render();
  byId('status').textContent = message;
}

function openEditor(record) {
  editingId = record?.id ?? null;
  form.reset();
  byId('form-error').textContent = '';
  byId('editor-title').textContent = record ? 'Edit record' : 'Add record';
  form.elements.month.value = record?.month ?? (monthFilter.value || '2026-06');
  form.elements.category.value = record?.category ?? categoryFilter.value;
  if (record) {
    form.elements.revenue.value = (record.revenue / 100).toFixed(2);
    form.elements.expenses.value = (record.expenses / 100).toFixed(2);
    form.elements.orders.value = record.orders;
  }
  editor.showModal();
}

function sortRecords() {
  records.sort((a, b) => b.month.localeCompare(a.month) || a.category.localeCompare(b.category));
}

async function deleteEntry(entry, button) {
  if (!confirm('Delete the ' + monthName(entry.month) + ' record for ' + entry.category + '?')) return;
  button.disabled = true;
  try {
    await request('/' + entry.id, 'DELETE');
    records = records.filter(row => row.id !== entry.id);
    refresh('Record deleted.');
  } catch (error) {
    byId('status').textContent = error.message;
    button.disabled = false;
  }
}

form.onsubmit = async event => {
  event.preventDefault();
  const input = new FormData(form);
  const record = {
    month: input.get('month'), category: input.get('category'),
    revenue: Math.round(Number(input.get('revenue')) * 100),
    expenses: Math.round(Number(input.get('expenses')) * 100),
    orders: Number(input.get('orders')),
  };
  const id = editingId;
  byId('save').disabled = true;
  byId('cancel').disabled = true;
  byId('form-error').textContent = '';
  try {
    const saved = await request(id ? '/' + id : '', id ? 'PUT' : 'POST', record);
    records = [...records.filter(row => row.id !== saved.id), saved];
    sortRecords();
    editor.close();
    const hidden = (monthFilter.value && monthFilter.value !== saved.month)
      || (categoryFilter.value && categoryFilter.value !== saved.category);
    refresh(hidden ? 'Record saved outside the active filters.' : 'Record saved.');
  } catch (error) {
    byId('form-error').textContent = error.message;
  } finally {
    byId('save').disabled = false;
    byId('cancel').disabled = false;
  }
};

function csvText(value) {
  const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

byId('export').onclick = () => {
  const rows = selected.map(row => [
    row.month, csvText(row.category), (row.revenue / 100).toFixed(2), (row.expenses / 100).toFixed(2),
    ((row.revenue - row.expenses) / 100).toFixed(2), row.orders,
  ].join(','));
  const url = URL.createObjectURL(new Blob(['\ufeff' + ['Month,Category,Revenue (MYR),Expenses (MYR),Profit (MYR),Orders', ...rows].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  const link = element('a');
  link.href = url;
  link.download = 'mis-financial-records' + (monthFilter.value ? '-' + monthFilter.value : '') + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  byId('status').textContent = 'Exported ' + selected.length + ' financial records.';
};

monthFilter.onchange = categoryFilter.onchange = render;
byId('reset').onclick = () => {
  monthFilter.value = categoryFilter.value = '';
  render();
};
byId('add').onclick = () => openEditor();
byId('cancel').onclick = () => editor.close();
editor.oncancel = event => { if (byId('save').disabled) event.preventDefault(); };
document.querySelectorAll('nav a').forEach(link => link.addEventListener('click', () => {
  document.querySelector('nav .active')?.classList.remove('active');
  link.classList.add('active');
}));

try {
  records = await request();
  sortRecords();
  refresh();
  byId('add').disabled = false;
} catch (error) {
  byId('status').textContent = 'Could not load records. Refresh to retry. ' + error.message;
}

