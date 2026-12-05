const key = 'audreywong2001-bot/MIS/records-v1';
const categories = ['Electronics', 'Home & Living', 'Office Supplies', 'Accessories'];
const months = [
  [[4800,3080,32],[2500,1670,26],[1500,1020,23],[1200,690,29]],
  [[5700,3500,38],[3200,1930,34],[1800,1190,27],[1300,780,32]],
  [[6900,4210,46],[4200,2400,44],[2200,1420,34],[1700,930,40]],
  [[5500,3970,37],[3300,2160,34],[1700,1160,26],[1500,860,36]],
  [[7500,4530,50],[4300,2520,45],[2400,1430,37],[1800,960,44]],
  [[8500,5100,56],[5000,2860,52],[2600,1530,40],[2400,1230,58]],
];

function seed() {
  return months.flatMap((rows, month) =>
    rows.map(([revenue, expenses, orders], index) => ({
      id: month * categories.length + index + 1,
      month: '2026-0' + (month + 1),
      category: categories[index],
      revenue: revenue * 100,
      expenses: expenses * 100,
      orders,
    })));
}

export async function request(path = '', method = 'GET', record) {
  const stored = localStorage.getItem(key);
  const rows = stored === null ? seed() : JSON.parse(stored);
  if (method === 'GET') return rows;

  const id = Number(path.slice(1));
  const index = rows.findIndex(row => row.id === id);
  if (method !== 'POST' && index === -1) throw new Error('Record no longer exists. Refresh the page.');
  if (method === 'DELETE') {
    rows.splice(index, 1);
    localStorage.setItem(key, JSON.stringify(rows));
    return { id };
  }

  const category = record.category.trim();
  if (!category) throw new Error('Enter a category name.');
  const matchingCategories = rows.filter(row => row.category.toLowerCase() === category.toLowerCase());
  if (matchingCategories.some(row => row.month === record.month && row.id !== id)) {
    throw new Error('This month and category already have a record. Edit the existing row.');
  }
  const saved = {
    ...record,
    category: matchingCategories[0]?.category ?? category,
    id: method === 'POST' ? Math.max(0, ...rows.map(row => row.id)) + 1 : id,
  };
  if (method === 'POST') rows.push(saved);
  else rows[index] = saved;
  localStorage.setItem(key, JSON.stringify(rows));
  return saved;
}

