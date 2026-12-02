import {relative} from './live.js';

export function activityStrip(list, announcement) {
  let previous = new Map(), signature;
  return function update(rows) {
    const working = rows.filter(row => row.state !== 'open' && row.state !== 'built');
    const recent = rows.filter(row => row.state === 'built' || row.reopened)
      .sort((a,b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0));
    const lines = [...working,...recent.slice(0,5)];
    const changes = rows.filter(row => previous.get(row.id) !== row.label && (row.state !== 'open' || previous.has(row.id)));
    if (!previous.size) {
      const count = rows.filter(row => row.state === 'built').length;
      announcement.textContent = count + ' placed · ' + working.length + ' in progress';
    } else if (changes.length) {
      const messages = changes.slice(0,3).map(row => row.title + ' · ' + row.label);
      if (changes.length > 3) messages.push((changes.length - 3) + ' other spots changed');
      announcement.textContent = messages.join('. ');
    }
    previous = new Map(rows.map(row => [row.id,row.label]));

    // Relative times are visible but only changes of state reach the live region.
    const text = lines.map(row => [row.id,row.title,[row.reopened || row.label,relative(row.at)].filter(Boolean).join(' · ')]);
    const next = JSON.stringify(text);
    if (next === signature) return;
    signature = next;
    const existing = new Map([...list.children].map(li => [li.dataset.id,li]));
    for (const [i,[id,title,status]] of text.entries()) {
      let li = existing.get(id);
      if (!li) {
        li = document.createElement('li');
        li.dataset.id = id;
        const link = document.createElement('a');
        link.href = '#' + id;
        li.append(link,document.createElement('span'));
      }
      li.firstChild.textContent = title;
      li.lastChild.textContent = ' · ' + status;
      if (list.children[i] !== li) list.insertBefore(li,list.children[i] || null);
      existing.delete(id);
    }
    for (const li of existing.values()) li.remove();
    if (!lines.length) {
      const empty = document.createElement('li');
      empty.textContent = 'Waiting for the first arrival.';
      list.append(empty);
    }
  };
}
