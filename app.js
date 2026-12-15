(() => {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const ALIASES = {
    query: ['query', 'queries', 'top queries', 'search query'],
    page: ['page', 'pages', 'url', 'top pages', 'landing page'],
    clicks: ['clicks', 'url clicks'],
    impressions: ['impressions'],
    ctr: ['ctr', 'url ctr', 'site ctr'],
    position: ['position', 'average position', 'avg position', 'avg. position']
  };
  const REQUIRED = ['query', 'page', 'clicks', 'impressions'];
  const state = { records: null, findings: [], skipped: 0, open: new Set(), load: 0 };

  const clean = (text) => String(text ?? '').trim().replace(/\s+/g, ' ');
  const headerKey = (text) => clean(String(text).replace(/^\uFEFF/, '').replace(/_/g, ' ')).toLowerCase();
  const percent = (value) => `${(value * 100).toFixed(1)}%`;
  const position = (value) => value === null ? '–' : value.toFixed(1);
  const count = (value) => value.toLocaleString();

  function pageKey(text) {
    try {
      const url = new URL(text);
      url.hash = '';
      return url.href;
    } catch {
      return text;
    }
  }

  // Accepts 1234, 1,234, 1.234, 1 234 and 1234.0. Returns null if invalid.
  function parseCount(text) {
    let value = String(text ?? '').trim();
    if (/^\d{1,3}([,.\s]\d{3})+$/.test(value)) value = value.replace(/[,.\s]/g, '');
    else if (/^\d+[.,]0+$/.test(value)) value = value.split(/[.,]/)[0];
    return /^\d+$/.test(value) ? Number(value) : null;
  }

  // Blank is allowed (null). Invalid or negative returns NaN.
  function parsePosition(text) {
    const value = String(text ?? '').trim();
    if (!value) return null;
    return /^\d+([.,]\d+)?$/.test(value) ? Number(value.replace(',', '.')) : NaN;
  }

  function parseCsv(text) {
    if (!text.replace(/^\uFEFF/, '').trim()) throw new Error('The file is empty. Choose a CSV with a header row and data rows.');
    if (text.startsWith('PK') || text.includes('\u0000')) {
      throw new Error('Unsupported file. ZIP, Excel and UTF-16 files cannot be read. Save the data as a UTF-8 CSV.');
    }
    const { data, errors } = Papa.parse(text.replace(/^\uFEFF/, ''), {
      skipEmptyLines: 'greedy',
      delimitersToGuess: [',', ';', '\t', '|']
    });
    const quoteError = errors.find((error) => error.type === 'Quotes');
    if (quoteError) {
      throw new Error(`Malformed quoting near record ${(quoteError.row ?? 0) + 1}. Fix the quotes and import again.`);
    }

    const headers = (data[0] || []).map(headerKey);
    const columns = {};
    for (const [name, aliases] of Object.entries(ALIASES)) {
      columns[name] = headers.findIndex((header) => aliases.includes(header));
    }
    const missing = REQUIRED.filter((name) => columns[name] < 0);
    if (missing.length) {
      throw new Error(`Missing column${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}. Each row needs query, page, clicks and impressions. Separate Queries and Pages exports are not supported.`);
    }
    if (data.length < 2) throw new Error('The file has a header but no data rows.');

    const records = new Map();
    let skipped = 0;
    for (const row of data.slice(1)) {
      const query = clean(row[columns.query]);
      const page = String(row[columns.page] ?? '').trim();
      const clicks = parseCount(row[columns.clicks]);
      const impressions = parseCount(row[columns.impressions]);
      const pos = columns.position < 0 ? null : parsePosition(row[columns.position]);
      const badShape = row.length < headers.length || row.slice(headers.length).some((cell) => cell.trim());
      if (badShape || !query || !page || clicks === null || impressions === null || Number.isNaN(pos)) {
        skipped++;
        continue;
      }
      const key = JSON.stringify([query.toLowerCase(), pageKey(page)]);
      const record = records.get(key) || {
        queryKey: query.toLowerCase(), query, page: pageKey(page),
        clicks: 0, impressions: 0, positionSum: 0, positionWeight: 0
      };
      record.clicks += clicks;
      record.impressions += impressions;
      if (pos !== null) {
        record.positionSum += pos * impressions;
        record.positionWeight += impressions;
      }
      records.set(key, record);
    }
    if (!records.size) throw new Error(`No valid rows. All ${skipped} rows had a blank query or page, invalid metrics or the wrong number of fields.`);
    return { records: [...records.values()], skipped };
  }

  const metrics = (items) => {
    const sum = (field) => items.reduce((total, item) => total + item[field], 0);
    const impressions = sum('impressions');
    const clicks = sum('clicks');
    const weight = sum('positionWeight');
    return {
      impressions, clicks,
      ctr: impressions ? clicks / impressions : 0,
      position: weight ? sum('positionSum') / weight : null
    };
  };

  function analyze(records, minImpressions, minShare) {
    const groups = new Map();
    for (const record of records) {
      if (!groups.has(record.queryKey)) groups.set(record.queryKey, []);
      groups.get(record.queryKey).push(record);
    }
    const findings = [];
    for (const [key, items] of groups) {
      const total = metrics(items);
      if (!total.impressions || total.impressions < minImpressions) continue;
      const pages = items.map((item) => {
        const share = item.impressions / total.impressions;
        return { url: item.page, ...metrics([item]), share, qualifies: item.impressions > 0 && share >= minShare };
      }).sort((a, b) => b.impressions - a.impressions);
      if (pages.filter((page) => page.qualifies).length < 2) continue;
      const high = total.impressions >= 100 && pages.filter((page) => page.share >= 0.3).length >= 2;
      findings.push({ key, query: items[0].query, ...total, pages, priority: high ? 'high' : 'review' });
    }
    return findings;
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function cells(row, values) {
    for (const [value, className] of values) row.append(element('td', value, className));
  }

  function detailTable(finding) {
    const table = element('table', undefined, 'page-list');
    table.append(element('caption', `All pages for “${finding.query}”`));
    const head = table.createTHead().insertRow();
    for (const label of ['Page', 'Impressions', 'Clicks', 'CTR', 'Share', 'Avg. position', 'Meets share threshold']) {
      const th = element('th', label);
      th.scope = 'col';
      head.append(th);
    }
    const body = table.createTBody();
    for (const page of finding.pages) {
      cells(body.insertRow(), [
        [page.url, 'url'], [count(page.impressions), 'num'], [count(page.clicks), 'num'],
        [percent(page.ctr), 'num'], [percent(page.share), 'num'], [position(page.position), 'num'],
        [page.qualifies ? 'Yes' : 'No']
      ]);
    }
    return table;
  }

  function render() {
    const term = $('search').value.trim().toLowerCase();
    const [field, direction] = $('sort').value.split('-');
    const rank = (finding) => finding.priority === 'high' ? 1 : 0;
    const visible = state.findings
      .filter((f) => !term || f.key.includes(term) || f.pages.some((p) => p.url.toLowerCase().includes(term)))
      .sort((a, b) => field === 'priority'
        ? rank(b) - rank(a) || b.impressions - a.impressions
        : (direction === 'asc' ? 1 : -1) * (a.impressions - b.impressions));

    const body = $('results-body');
    body.replaceChildren();
    visible.forEach((finding, index) => {
      const row = body.insertRow();
      const open = state.open.has(finding.key);
      const heading = element('th');
      heading.scope = 'row';
      const toggle = element('button', finding.query, 'row-toggle');
      toggle.type = 'button';
      toggle.setAttribute('aria-expanded', open);
      toggle.setAttribute('aria-controls', `detail-${index}`);
      heading.append(toggle);
      row.append(heading);

      const top = finding.pages.filter((page) => page.qualifies).slice(0, 3);
      cells(row, [
        [count(finding.impressions), 'num'], [count(finding.clicks), 'num'],
        [percent(finding.ctr), 'num'], [count(finding.pages.length), 'num']
      ]);
      const urls = element('td', undefined, 'url');
      const shares = element('td', undefined, 'num');
      for (const page of top) {
        urls.append(element('div', page.url));
        shares.append(element('div', percent(page.share)));
      }
      row.append(urls, shares);
      cells(row, [[position(finding.position), 'num']]);
      const priority = element('td');
      priority.append(element('span', finding.priority === 'high' ? 'High' : 'Review', `priority priority-${finding.priority}`));
      row.append(priority);

      const detail = body.insertRow();
      detail.id = `detail-${index}`;
      detail.className = 'detail-row';
      detail.hidden = !open;
      const cell = detail.insertCell();
      cell.colSpan = 9;
      cell.append(detailTable(finding));

      toggle.addEventListener('click', () => {
        detail.hidden = !detail.hidden;
        toggle.setAttribute('aria-expanded', !detail.hidden);
        state.open[detail.hidden ? 'delete' : 'add'](finding.key);
      });
    });

    $('empty').hidden = visible.length > 0;
    $('empty').textContent = state.findings.length
      ? 'No findings match this filter. Change or clear the search.'
      : 'No overlap signals at these thresholds. Try lowering the minimum impressions or page share.';
    $('export').disabled = !state.findings.length;
  }

  function showError(message) {
    $('error').textContent = message;
    $('error').hidden = !message;
    if (message) $('status').textContent = '';
  }

  function update() {
    if (!state.records) return;
    const minImpressions = $('min-impressions').valueAsNumber;
    const minShare = $('min-share').valueAsNumber;
    if (!(minImpressions >= 0) || !(minShare >= 0 && minShare <= 100)) {
      $('results').hidden = true;
      showError('Enter a minimum of 0 or more impressions and a page share from 0 to 100.');
      return;
    }
    showError('');
    state.findings = analyze(state.records, minImpressions, minShare / 100);
    const high = state.findings.filter((finding) => finding.priority === 'high').length;
    $('summary').textContent = `${count(state.findings.length)} queries to review, ${count(high)} high priority. ${count(state.records.length)} query-page pairs read. ${count(state.skipped)} rows skipped.`;
    $('results').hidden = false;
    render();
  }

  function clearData() {
    state.records = null;
    state.findings = [];
    state.skipped = 0;
    state.open.clear();
    $('results-body').replaceChildren();
    $('results').hidden = true;
    $('search').value = '';
    $('file-input').value = '';
    $('status').textContent = '';
    showError('');
  }

  async function load(read, name) {
    const token = ++state.load;
    clearData();
    $('status').textContent = `Reading ${name}…`;
    try {
      if (!window.Papa) throw new Error('The CSV parser did not load. Check your connection or content blocker, then reload.');
      const text = await read();
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (token !== state.load) return;
      Object.assign(state, parseCsv(text));
      $('status').textContent = `Loaded ${name}.`;
      update();
    } catch (error) {
      if (token === state.load) showError(error.message);
    }
  }

  const loadFile = (file) => file && load(() => file.text(), file.name);

  async function fetchSample() {
    const response = await fetch('sample-data.csv').catch(() => null);
    if (!response || !response.ok) throw new Error('Could not load the sample. Serve this folder over HTTP rather than opening the file directly.');
    return response.text();
  }

  function exportCsv() {
    // Prefix formula-like text so spreadsheets do not execute it.
    const safe = (text) => /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
    const data = state.findings.flatMap((finding) => finding.pages.map((page) => [
      safe(finding.query), safe(page.url), page.clicks, page.impressions, percent(page.ctr),
      page.position === null ? '' : page.position.toFixed(2), percent(page.share), finding.priority
    ]));
    const csv = Papa.unparse({
      fields: ['query', 'page', 'clicks', 'impressions', 'ctr', 'position', 'page_share', 'priority'],
      data
    });
    const link = element('a');
    link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    link.download = 'overlap-signals.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  $('choose-file').addEventListener('click', () => $('file-input').click());
  $('file-input').addEventListener('change', (event) => loadFile(event.target.files[0]));
  $('load-sample').addEventListener('click', () => load(fetchSample, 'sample data'));
  $('search').addEventListener('input', render);
  $('sort').addEventListener('change', render);
  $('min-impressions').addEventListener('change', update);
  $('min-share').addEventListener('change', update);
  $('export').addEventListener('click', exportCsv);
  $('reset').addEventListener('click', () => {
    state.load++;
    clearData();
    $('min-impressions').value = 50;
    $('min-share').value = 15;
    $('sort').selectedIndex = 0;
    $('choose-file').focus();
  });

  // Stop a missed drop from navigating to the file.
  for (const type of ['dragover', 'drop']) window.addEventListener(type, (event) => event.preventDefault());
  const zone = $('dropzone');
  zone.addEventListener('dragover', () => zone.classList.add('is-dragging'));
  zone.addEventListener('dragleave', () => zone.classList.remove('is-dragging'));
  zone.addEventListener('drop', (event) => {
    zone.classList.remove('is-dragging');
    loadFile(event.dataTransfer.files[0]);
  });
})();
