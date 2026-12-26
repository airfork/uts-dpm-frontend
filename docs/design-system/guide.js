// Local, fictional examples. No account, persistence or delivery.
const find = (selector) => document.querySelector(selector);
const id = (name) => document.getElementById(name);
const root = find('.uts');
const paths = {
  moon: 'M20.6 14A9 9 0 0 1 10 3.4 9 9 0 1 0 20.6 14Z',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
  down: 'M6 9l6 6 6-6',
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  edit: 'M14 5l5 5M3 21l5-1L21 7a2 2 0 0 0 0-3l-1-1a2 2 0 0 0-3 0L4 16Z',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.5',
};
const icon = (name) =>
  '<svg class="glyph" aria-hidden="true" viewBox="0 0 24 24"><path d="' + paths[name] + '"/></svg>';
function switcher(selector, render) {
  const buttons = [...find(selector).querySelectorAll('button')];
  function select(index) {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === index));
    if (index >= 0) render(index, buttons[index]);
  }
  buttons.forEach((b, i) => (b.onclick = () => select(i)));
  select(0);
  return select;
}
switcher('.pages', (_, button) => {
  for (const section of document.querySelectorAll('main>section'))
    section.hidden = section.id !== button.getAttribute('aria-controls');
});
function theme(dark) {
  root.dataset.theme = dark ? 'dark' : 'light';
  id('theme').innerHTML = icon(dark ? 'sun' : 'moon');
  id('theme').setAttribute('aria-label', dark ? 'Use light theme' : 'Use dark theme');
  id('themeName').textContent = dark ? 'Dark theme' : 'Light theme';
  const css = getComputedStyle(root);
  const roles = {
    navy: 'Masthead',
    orange: 'Current section',
    paper: 'Page',
    wash: 'Quiet surface',
    text: 'Text',
    muted: 'Secondary text',
    edge: 'Field edge',
    link: 'Secondary action',
    focus: 'Focus',
    issue: 'Error',
    primary: 'Primary action',
    'on-primary': 'Action label',
  };
  id('palette').innerHTML = Object.entries(roles)
    .map(
      ([role, label]) =>
        '<div class="sample"><span class="swatch" style="background:var(--' +
        role +
        ')"></span>' +
        label +
        '<small>' +
        css
          .getPropertyValue('--' + role)
          .trim()
          .toUpperCase() +
        '</small></div>'
    )
    .join('');
}
id('theme').onclick = () => theme(root.dataset.theme === 'light');
theme(matchMedia('(prefers-color-scheme: dark)').matches);
const samples = {
  title: 'My DPMs',
  heading: 'Shift details',
  value: 'Avery Lindqvist',
  body: 'Helped a rider find a lost phone.',
  small: 'Dec 14, 2026',
  caption: '32 / 250',
};
for (const [role, label] of Object.entries(samples)) {
  const size = getComputedStyle(root).getPropertyValue('--' + role);
  id('typeScale').insertAdjacentHTML(
    'beforeend',
    '<div class="sample"><span style="font-size:var(--' +
      role +
      ');font-weight:' +
      (['title', 'heading', 'value'].includes(role) ? 600 : 400) +
      '">' +
      label +
      '</span><small>' +
      role +
      ' · ' +
      parseFloat(size) * 16 +
      'px</small></div>'
  );
}
for (const n of [1, 2, 3, 4, 6, 8])
  id('spacing').insertAdjacentHTML(
    'beforeend',
    '<span><i style="height:var(--space-' +
      n +
      ');width:var(--space-' +
      n +
      ')"></i>' +
      n * 4 +
      'px</span>'
  );

// Field examples
const drivers = [
  ['Avery Lindqvist'],
  ['Alex Kim', 'alex.kim@example.org'],
  ['Alex Kim', 'alex.kim2@example.org'],
  ['Jane Doe'],
  ['Jordan Chen'],
  ['Maya Harris'],
  ['Eli Bennett'],
  ['Riley Patel'],
  ['Marcus Reed'],
  ['Sam Ortiz'],
];
const types = [
  ['Off route', '−1 pt'],
  ['Late to block', '−1 pt'],
  ['Customer commendation', '+2 pts'],
  ['Picked up block', '+1 pt'],
];
const choices = { driver: drivers, type: types };
const selected = {};
const day = '2026-12-14';
const shift = {
  date: ['Date', ''],
  block: ['Block', '11'],
  location: ['Location', 'OFF'],
  start: ['Start', '0600'],
  end: ['End', '1000'],
};
const keys = [...Object.keys(choices), ...Object.keys(shift)];
function field(key, label, content) {
  return (
    '<div class="field"><label for="' +
    key +
    '">' +
    label +
    '</label>' +
    content +
    '<span class="error" id="' +
    key +
    'Error" role="alert"></span></div>'
  );
}
function error(key, message = '') {
  id(key).setAttribute('aria-invalid', !!message);
  id(key + 'Error').textContent = message;
  return !message;
}
function showSelection(key, chosen) {
  const input = id(key);
  const summary = id(key + 'Choice');
  input.closest('.lookup').hidden = chosen;
  summary.hidden = !chosen;
  input.closest('.field').querySelector('label').htmlFor = chosen ? summary.id : key;
}
function focusDriver() {
  id(selected.driver === undefined ? 'driver' : 'driverChoice').focus();
}
function commit(key, index) {
  selected[key] = index;
  const item = choices[key][index];
  id(key).value = item?.[0] ?? '';
  id(key + 'Hint').textContent = item?.[1] ?? '';
  id(key + 'Value').textContent = id(key).value;
  showSelection(key, !!item);
  error(key);
}
function lookup(key, label, placeholder) {
  const input =
    '<input id="' +
    key +
    '" role="combobox" required aria-expanded="false" aria-autocomplete="list" aria-controls="' +
    key +
    'List" aria-describedby="' +
    key +
    'Error" placeholder="' +
    placeholder +
    '">';
  const hint = '<small id="' + key + 'Hint" role="status"></small>';
  const summary =
    '<button class="choice numbers" type="button" id="' +
    key +
    'Choice" hidden>' +
    '<span id="' +
    key +
    'Value"></span>' +
    hint +
    '<span>Change</span></button>';
  const trigger =
    '<button type="button" class="action icon" aria-label="Show ' +
    label.toLowerCase() +
    ' choices" tabindex="-1">' +
    icon('down') +
    '</button>';
  const control =
    '<div class="lookup">' + (key === 'driver' ? icon('search') : '') + input + trigger + '</div>';
  const list =
    '<div class="options" tabindex="-1" role="listbox" aria-label="' +
    label +
    '" id="' +
    key +
    'List" hidden></div>';
  id('choices').insertAdjacentHTML(
    'beforeend',
    field(key, label, '<div class="picker">' + summary + control + list + '</div>')
  );
  const el = id(key),
    menu = id(key + 'List'),
    toggle = el.parentElement.querySelector('button');
  let active = -1,
    options = [];
  function close() {
    menu.hidden = true;
    el.setAttribute('aria-expanded', 'false');
    el.removeAttribute('aria-activedescendant');
  }
  function mark(next) {
    if (!options.length) return;
    active = (next + options.length) % options.length;
    options.forEach((o, i) => o.setAttribute('aria-selected', i === active));
    const option = options[active];
    el.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
  }
  function open() {
    const query = selected[key] !== undefined ? '' : el.value.toLowerCase().trim();
    el.setAttribute('aria-expanded', 'true');
    el.removeAttribute('aria-activedescendant');
    menu.hidden = false;
    menu.replaceChildren();
    active = -1;
    options = [];
    choices[key].forEach(([name, detail], i) => {
      if (!name.toLowerCase().includes(query)) return;
      const option = document.createElement('div');
      option.id = key + 'Option' + i;
      option.setAttribute('role', 'option');
      option.innerHTML =
        '<span>' + name + '</span>' + (detail ? '<small>' + detail + '</small>' : '');
      option.onclick = () => {
        commit(key, i);
        close();
        id(key + 'Choice').focus();
        changed();
      };
      options.push(option);
      menu.append(option);
    });
    if (!options.length)
      menu.innerHTML = '<div role="option" aria-disabled="true">No matches</div>';
    else {
      options.forEach((option, i) => {
        option.setAttribute('aria-posinset', i + 1);
        option.setAttribute('aria-setsize', options.length);
      });
      if (selected[key] !== undefined) mark(selected[key]);
    }
  }
  const summaryButton = id(key + 'Choice');
  summaryButton.onclick = () => {
    showSelection(key, false);
    el.focus();
    el.select();
    open();
  };
  summaryButton.onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      summaryButton.click();
    }
  };
  el.oninput = () => {
    selected[key] = undefined;
    id(key + 'Hint').textContent = '';
    open();
  };
  el.onclick = open;
  toggle.onmousedown = (e) => e.preventDefault();
  menu.onmousedown = (e) => e.preventDefault();
  toggle.onclick = () => {
    el.focus();
    if (menu.hidden) open();
    else close();
  };
  el.onblur = () => {
    close();
    if (selected[key] !== undefined) showSelection(key, true);
  };
  el.onkeydown = (e) => {
    if (e.key === 'Escape' && !menu.hidden) {
      e.preventDefault();
      close();
      if (selected[key] !== undefined) {
        showSelection(key, true);
        summaryButton.focus();
      }
    } else if (['ArrowUp', 'ArrowDown'].includes(e.key)) {
      e.preventDefault();
      if (menu.hidden) {
        open();
        if (active !== -1) return;
      }
      mark(e.key === 'ArrowDown' ? active + 1 : active < 0 ? options.length - 1 : active - 1);
    } else if (e.key === 'Enter' && !menu.hidden) {
      e.preventDefault();
      options[active]?.click();
    }
  };
}
lookup('driver', 'Driver', 'e.g. Jane Doe');
lookup('type', 'DPM type', 'Select a type');
for (const [key, [label, hint]] of Object.entries(shift)) {
  const time = ['start', 'end'].includes(key);
  const attr = key === 'date' ? 'type="date"' : time ? 'inputmode="numeric"' : 'maxlength="5"';
  id('shift').insertAdjacentHTML(
    'beforeend',
    field(
      key,
      label,
      '<input class="control" id="' +
        key +
        '" required aria-describedby="' +
        key +
        'Error" ' +
        attr +
        ' placeholder="e.g. ' +
        hint +
        '">'
    )
  );
  if (time) id(key).onblur = () => normalizeTime(key);
}
function normalizeTime(key) {
  const raw = id(key).value.trim();
  if (/^\d{1,2}:\d\d$/.test(raw)) id(key).value = raw.replace(':', '').padStart(4, '0');
}
function valid(key) {
  if (key === 'start' || key === 'end') normalizeTime(key);
  const val = id(key).value.trim();
  if (key in choices && selected[key] === undefined)
    return error(
      key,
      key === 'type' ? 'Choose a type from the list.' : 'Select a driver from the list.'
    );
  if (!val)
    return error(
      key,
      'Enter ' +
        {
          date: 'a date.',
          block: 'a block.',
          location: 'a location.',
          start: 'a start time.',
          end: 'an end time.',
        }[key]
    );
  if (['start', 'end'].includes(key) && !/^([01]\d|2[0-3])[0-5]\d$/.test(val))
    return error(key, 'Enter a time such as 0730 or 07:30.');
  return error(key);
}
const inputs = [...keys, 'notes'];
function display() {
  id('count').textContent = id('notes').value.length + ' / 250';
  id('clear').disabled = !inputs.some((k) => id(k).value !== (k === 'date' ? day : ''));
}
function changed() {
  display();
  selectExample(-1);
  id('receipt').replaceChildren();
}
id('entry').oninput = (e) => {
  if (keys.includes(e.target.id)) error(e.target.id);
  changed();
};
const selectExample = switcher('#fields .modes', (mode) => {
  id('receipt').replaceChildren();
  for (const key of keys) error(key);
  commit('driver', mode === 1 ? 0 : undefined);
  commit('type', mode ? 0 : undefined);
  for (const [key, [, hint]] of Object.entries(shift))
    id(key).value = key === 'date' ? day : mode ? hint : '';
  id('notes').value = mode ? 'Missed the turn at the hospital stop.' : '';
  if (mode === 2) {
    id('start').value = '2560';
    valid('driver');
    valid('start');
  }
  display();
});
id('clear').onclick = () => {
  const previous = { ...selected },
    values = inputs.map((k) => id(k).value);
  selectExample(0);
  id('receipt').innerHTML = 'Draft cleared. <button class="action">Undo</button>';
  find('#receipt button').onclick = () => {
    for (const key in choices) commit(key, previous[key]);
    inputs.forEach((k, i) => (id(k).value = values[i]));
    changed();
    focusDriver();
  };
  id('driver').focus();
};
function send() {
  const invalid = keys.filter((key) => !valid(key));
  if (invalid.length) {
    id(invalid[0]).focus();
    return;
  }
  const submission = [
    ...drivers[selected.driver],
    ...types[selected.type],
    id('date').value,
    'Block ' + id('block').value.trim().toUpperCase(),
    'Ref DPM-1204',
  ].join(' · ');
  selectExample(0);
  id('receipt').textContent = 'Sent for review. ' + submission;
  id('driver').focus();
}
id('entry').onsubmit = (e) => {
  e.preventDefault();
  send();
};
id('send').onclick = (e) => {
  e.preventDefault();
  send();
};

// Compare individual records and batch review with the same sample data.
id('prev').innerHTML = icon('prev');
id('next').innerHTML = icon('next');
id('balance').insertAdjacentHTML('beforeend', icon('info'));
id('balance').onclick = () => {
  id('breakdown').hidden = !id('breakdown').hidden;
  id('balance').setAttribute('aria-expanded', !id('breakdown').hidden);
};
const historyRows = [
  ['Dec 14', 2, '11', '0700 – 1500', 'Helped a rider retrieve a lost phone.'],
  ['Dec 6', 1, 'EB3', '0600 – 1000', 'Arrived three minutes after the scheduled start.'],
  ['Nov 28', 3, '22', '2200 – 0200', 'Covered an open shift.'],
  ['Nov 20', 0, 'EB2', '1000 – 1400', 'Missed a turn and returned to the route.'],
  ['Nov 11', 2, '14', '0700 – 1500', 'Helped a rider find a connecting bus.'],
  ['Oct 30', 3, '11', '0600 – 1000', 'Covered a morning block.'],
  ['Oct 23', 1, '13', '1000 – 1400', 'Arrived two minutes late.'],
  ['Oct 12', 3, '22', '2200 – 0200', 'Covered an open evening shift.'],
  ['Sep 24', 0, 'EB2', '1000 – 1400', 'Returned to the route after calling dispatch.'],
  ['Sep 15', 1, '14', '0700 – 1500', 'Arrived five minutes late.'],
  ['Aug 29', 3, 'EB3', '0600 – 1000', 'Covered an open shift.'],
  ['Aug 12', 1, '22', '2200 – 0200', 'Arrived three minutes late.'],
];
let offset = 0;
// The immutable fixture index identifies a record across page sizes.
const expandedRows = new Set();
let lastExpanded;
const compact = matchMedia('(max-width:42.5rem)');
function size() {
  return compact.matches ? 10 : Number(id('size').value);
}
function renderHistory() {
  const end = Math.min(offset + size(), historyRows.length);
  id('range').textContent = offset + 1 + '–' + end + ' of ' + historyRows.length + ' DPMs';
  id('rows').replaceChildren();
  historyRows.slice(offset, end).forEach(([date, index, block, hours, note], i) => {
    const row = offset + i;
    const [type, points] = types[index];
    const record = document.createElement('button');
    record.id = 'row' + row;
    record.className = 'record ledger numbers';
    record.setAttribute('aria-expanded', expandedRows.has(row));
    record.setAttribute(
      'aria-label',
      ['Shift date ' + date + ', 2026', type, 'Block ' + block, points].join(', ')
    );
    record.setAttribute('aria-controls', 'detail' + row);
    record.innerHTML =
      '<time>' +
      date +
      ', 2026</time><span class="name">' +
      type +
      '</span><span>' +
      block +
      '</span><span>' +
      points +
      '</span>' +
      icon('down');
    const detail = document.createElement('div');
    detail.id = 'detail' + row;
    detail.hidden = !expandedRows.has(row);
    detail.className = 'extra';
    detail.innerHTML =
      '<small class="numbers">Block ' +
      block +
      ' · ' +
      hours +
      ' · Entered ' +
      date +
      ', 2026</small><p>' +
      note +
      '</p>';
    record.onclick = () => {
      detail.hidden = !detail.hidden;
      record.setAttribute('aria-expanded', !detail.hidden);
      if (detail.hidden) expandedRows.delete(row);
      else expandedRows.add(row);
      lastExpanded = detail.hidden ? undefined : row;
    };
    id('rows').append(record, detail);
  });
  id('prev').disabled = offset === 0;
  id('next').disabled = end === historyRows.length;
}
function turn(delta) {
  lastExpanded = undefined;
  offset += delta * size();
  renderHistory();
  find('#rows button').focus();
}
id('prev').onclick = () => turn(-1);
id('next').onclick = () => turn(1);
id('size').onchange = compact.onchange = () => {
  const focused = document.activeElement.closest('.record');
  const target = focused ? Number(focused.id.slice(3)) : (lastExpanded ?? offset);
  offset = Math.floor(target / size()) * size();
  renderHistory();
  if (focused) id('row' + target).focus();
};
renderHistory();
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);
const points = (n) => signed(n) + (Math.abs(n) === 1 ? ' pt' : ' pts');
const shifts = [
  ['11', '0600 – 1000', 'Marcus Reed', 'Picked up block', 1],
  ['14', '0600 – 1000', 'Eli Bennett', 'Picked up block', 1],
  ['18', '1000 – 1400', 'Jane Doe', 'Did not show', -10],
  ['22', '1800 – 2200', 'Avery Lindqvist', 'Picked up block', 1],
  ['26', '1500 – 1900', 'Maya Harris', 'Picked up block', 1],
  ['27', '1200 – 1600', 'Casey Turner', 'Picked up block', 1],
  ['28', '1600 – 2000', 'Morgan Bell', 'Picked up block', 1],
  ['30', '0700 – 1100', 'Nora Davis', 'Did not show', -10],
  ['31', '1200 – 1600', 'Andre Lewis', 'Picked up block', 1],
  ['32', '1400 – 1800', 'April Wang', 'Picked up block', 1],
  ['33', '1500 – 1900', 'Chris Cole', 'Picked up block', 1],
  ['34', '1800 – 2200', 'Lee Porter', 'Picked up block', 1],
  ['35', '0800 – 1200', 'Skyler Khan', 'Did not show', -10],
  ['36', '0900 – 1300', 'Jamie Brooks', 'Picked up block', 1],
  ['40', '1800 – 2200', 'Sonia Ray', 'Picked up block', 1],
  ['41', '2200 – 0200', 'Noah Patel', 'Picked up block', 1],
  ['42', '1600 – 2000', 'Cam Nguyen', 'Picked up block', 1],
  ['EB1', '0600 – 1000', 'Mina Walker', 'Picked up block', 1],
  ['EB2', '0700 – 1100', 'Riley Patel', 'Picked up block', 1],
  ['EB3', '0830 – 1200', 'Jordan Chen', 'Did not show', -10],
];
const countShifts = (sign) => shifts.filter((row) => Math.sign(row[4]) === sign).length;
id('batchCounts').textContent =
  shifts.length +
  ' shifts · ' +
  countShifts(1) +
  ' positive · ' +
  countShifts(-1) +
  ' negative · ' +
  countShifts(0) +
  ' zero';
for (const [block, time, driver, type, change] of shifts) {
  const tr = find('#batch tbody').insertRow();
  for (const cell of [block, time, driver, type, points(change)])
    tr.insertCell().textContent = cell;
}
switcher('#lists .modes', (i) => {
  const batch = i === 2;
  const empty = i === 1;
  id('listTitle').textContent = batch ? 'AutoGen' : 'My DPMs';
  id('history').hidden = batch;
  id('batch').hidden = !batch;
  id('emptyHistory').hidden = !empty;
  id('historyPeriod').hidden = empty;
  id('breakdown').hidden = true;
  id('balance').setAttribute('aria-expanded', 'false');
  for (const node of document.querySelectorAll('#history .headings, #rows, #history .pager'))
    node.hidden = empty;
});

// Each decision case is isolated from the others.
const panel = id('decision');
function focusPanel() {
  panel.tabIndex = -1;
  panel.focus();
}
function finish(text, restart) {
  panel.innerHTML =
    '<p role="status" class="notice">' +
    text +
    '</p><div><button class="action outline" id="restart">Try again</button></div>';
  id('restart').onclick = () => {
    restart();
    focusPanel();
  };
  focusPanel();
}
function approval() {
  panel.innerHTML =
    '<div><h2>Avery Lindqvist</h2><p class="muted numbers">Dec 14, 2026 · Block EB2 · OFF · 0700 – 1500</p><p class="muted numbers">Submitted by Jordan Chen · Dec 14, 2026 · 1520 ET</p></div>' +
    '<div class="summary"><strong>Off route</strong><p>Missed the turn at the hospital stop. Dispatch gave directions back to Jefferson Park Ave.</p></div>' +
    '<div><div class="group"><strong id="suggestion">Suggested change · −1 pt</strong><button id="edit" class="action icon" aria-label="Edit points" aria-expanded="false" aria-controls="score">' +
    icon('edit') +
    '</button></div>' +
    '<div id="score" hidden><label for="amount">Point change</label><input class="control" type="number" min="-50" max="50" step="1" id="amount" value="-1" aria-describedby="amountError"><span role="alert" id="amountError" class="error"></span></div><p class="muted numbers" id="impact" aria-live="polite"></p></div>' +
    '<div id="approveActions" class="actions"><button class="action danger" id="deny">Deny</button><button class="action primary" id="approve">Approve</button></div><div class="notice" id="confirm" hidden></div>';
  function update() {
    const value = id('amount').valueAsNumber;
    const ok = Number.isInteger(value) && Math.abs(value) <= 50;
    id('approve').disabled = !ok;
    error('amount', ok ? '' : 'Enter a whole number from −50 to +50.');
    id('impact').textContent = ok ? 'Balance after approval · +4 → ' + points(4 + value) : '';
    id('approve').textContent = ok ? 'Approve ' + points(value) : 'Approve';
  }
  id('amount').oninput = update;
  id('edit').onclick = () => {
    const open = id('score').hidden;
    id('score').hidden = !open;
    id('edit').setAttribute('aria-expanded', open);
    if (open) {
      id('amount').focus();
      id('amount').select();
    } else {
      id('amount').value = '-1';
      update();
    }
  };
  update();
  function decide(yes) {
    const value = id('amount').valueAsNumber;
    const apply = () =>
      finish(
        yes
          ? 'Approved. Avery’s balance is now ' + points(4 + value) + '.'
          : 'Denied. Avery’s balance stays at +4 pts.',
        approval
      );
    if (yes && value === -1) {
      apply();
      return;
    }
    const box = id('confirm');
    box.hidden = false;
    id('approveActions').hidden = true;
    id('amount').disabled = id('edit').disabled = true;
    box.innerHTML =
      '<p><strong>Avery Lindqvist · Dec 14, 2026 · Block EB2</strong></p><p>' +
      (yes
        ? 'Change Off route from −1 pt to ' +
          points(value) +
          ' and approve? Balance · +4 → ' +
          points(4 + value) +
          '.'
        : 'Deny Off route (−1 pt)? Avery’s balance will stay at +4 pts.' +
          (value === -1
            ? ''
            : ' Your ' +
              (id('approve').disabled ? 'point' : points(value)) +
              ' edit will be discarded.')) +
      '</p><div class="group between"><button class="action" id="cancel">Cancel</button><button class="action ' +
      (yes ? 'primary' : 'danger') +
      '" id="apply">' +
      (yes ? 'Approve ' + points(value) : 'Deny DPM') +
      '</button></div>';
    id('cancel').onclick = () => {
      box.hidden = true;
      id('approveActions').hidden = false;
      id('amount').disabled = id('edit').disabled = false;
      id(yes ? 'approve' : 'deny').focus();
    };
    box.onkeydown = (e) => {
      if (e.key === 'Escape') id('cancel').click();
      if (e.key === 'Enter' && e.repeat) e.preventDefault();
    };
    id('apply').onclick = apply;
    id('cancel').focus();
  }
  id('approve').onclick = () => decide(true);
  id('deny').onclick = () => decide(false);
}
function missing() {
  panel.innerHTML =
    '<div><h2>Submission unconfirmed</h2><p class="muted">Avery Lindqvist · Off route · −1 pt</p><p class="muted">Dec 14, 2026 · Block EB2 · 0700 – 1500 · Ref DPM-1205</p></div><div class="notice"><p>We couldn’t confirm whether this DPM was received. Check its status before sending it again.</p><div class="group"><button class="action primary" id="check">Check status</button><button class="action" id="another">Start a different DPM</button></div></div>';
  id('another').onclick = () => {
    find('button[aria-controls="fields"]').click();
    focusDriver();
  };
  const button = id('check');
  button.onclick = () => {
    button.disabled = true;
    button.textContent = 'Checking…';
    setTimeout(() => {
      if (button.isConnected)
        finish('Received for review. Ref DPM-1205. No need to resend.', missing);
    }, 700);
  };
}
function reset() {
  panel.innerHTML =
    '<div><h2>Reset part-time balances?</h2><p class="muted">22 part-time accounts · 7 balances will change to zero · 15 already at zero</p></div><p>Hide 29 approved DPMs, including 1 currently shown in My DPMs. Admin history keeps those records. Full-time accounts stay unchanged. This cannot be undone.</p><p>4 pending DPMs stay open. Approving them later will affect the new balances.</p><div><label for="challenge">Type RESET to reset 22 part-time accounts</label><input class="control" autocomplete="off" id="challenge"></div><div class="group between"><button class="action" id="cancelReset">Cancel</button><button class="action danger" id="reset" disabled>Reset balances</button></div>';
  id('challenge').oninput = () => (id('reset').disabled = id('challenge').value !== 'RESET');
  id('reset').onclick = () =>
    finish('7 balances reset. 29 approved DPMs hidden from drivers.', reset);
  id('cancelReset').onclick = () => finish('Reset canceled. No balances changed.', reset);
}
switcher('#decisions .modes', (i) => [approval, missing, reset][i]());
