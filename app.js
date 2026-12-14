let config, baseUrl, headers;
let editingId = null;

const PRIORITIES = ['low', 'medium', 'high'];
const DEFAULT_COLORS = { low: '#2e9e5b', medium: '#d98a00', high: '#d64545' };
const COLOR_KEY = 'priority-colors';

const priorityInput = document.getElementById('task-priority');
const form = document.getElementById('task-form');
const titleInput = document.getElementById('task-title');
const descInput = document.getElementById('task-description');
const submitBtn = document.getElementById('task-submit');
const list = document.getElementById('task-list');
const statusEl = document.getElementById('status-message');

const colors = loadColors();

function loadColors() {
  try {
    return { ...DEFAULT_COLORS, ...JSON.parse(localStorage.getItem(COLOR_KEY)) };
  } catch (e) {
    return { ...DEFAULT_COLORS };
  }
}

function saveColors() {
  try {
    localStorage.setItem(COLOR_KEY, JSON.stringify(colors));
  } catch (e) {
    setStatus('Color changed, but it could not be saved in this browser.', true);
  }
}

function applyColor(item) {
  const color = colors[item.dataset.priority] || colors.medium;
  item.style.borderLeft = `6px solid ${color}`;
  item.style.paddingLeft = '12px';
  item.querySelector('.task-priority').style.color = color;
}

function createColorPickers() {
  const panel = document.createElement('fieldset');
  panel.className = 'priority-colors';
  const legend = document.createElement('legend');
  legend.textContent = 'Priority colors';
  panel.appendChild(legend);

  PRIORITIES.forEach(p => {
    const label = document.createElement('label');
    label.style.marginRight = '16px';

    const input = document.createElement('input');
    input.type = 'color';
    input.value = colors[p];
    input.addEventListener('input', () => {
      colors[p] = input.value;
      saveColors();
      list.querySelectorAll('.task-item').forEach(applyColor);
    });

    label.append(p[0].toUpperCase() + p.slice(1) + ' ', input);
    panel.appendChild(label);
  });

  list.before(panel);
}

function setStatus(msg, isError = false) {
  statusEl.textContent = msg;
  statusEl.className = isError ? 'error' : '';
}

async function api(path, options = {}) {
  const res = await fetch(`${baseUrl}/${config.tableName}${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers || {}) }
  });
  if (!res.ok) throw new Error(`Request failed (${res.status})`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

async function loadTasks() {
  try {
    const tasks = await api('?select=*&order=id.asc');
    render(tasks);
    setStatus(tasks.length ? '' : 'No tasks yet. Add one above.');
  } catch (e) {
    setStatus('Could not load tasks: ' + e.message, true);
  }
}

function render(tasks) {
  list.innerHTML = '';
  tasks.forEach(t => {
    const level = t.priority || 'medium';

    const item = document.createElement('div');
    item.className = 'task-item priority-' + level + (t.completed ? ' done' : '');
    item.dataset.id = t.id;
    item.dataset.priority = level;

    const title = document.createElement('p');
    title.className = 'task-title';
    title.textContent = t.title;

    const priority = document.createElement('p');
    priority.className = 'task-priority';
    priority.textContent = level + ' priority';

    const desc = document.createElement('p');
    desc.className = 'task-description';
    desc.textContent = t.description || '';

    const status = document.createElement('p');
    status.className = 'task-status';
    status.textContent = t.completed ? 'Completed' : 'Not completed';

    const toggle = document.createElement('button');
    toggle.className = 'toggle-task';
    toggle.textContent = t.completed ? 'Mark incomplete' : 'Mark complete';
    toggle.addEventListener('click', () => toggleTask(t));

    const edit = document.createElement('button');
    edit.className = 'edit-task';
    edit.textContent = 'Edit';
    edit.addEventListener('click', () => startEdit(t));

    const del = document.createElement('button');
    del.className = 'delete-task';
    del.textContent = 'Delete';
    del.addEventListener('click', () => deleteTask(t.id));

    item.append(title, priority, desc, status, toggle, edit, del);
    applyColor(item);
    list.appendChild(item);
  });
}

function startEdit(t) {
  editingId = t.id;
  titleInput.value = t.title;
  descInput.value = t.description || '';
  priorityInput.value = t.priority || 'medium';
  submitBtn.textContent = 'Save changes';
  titleInput.focus();
}

function resetForm() {
  editingId = null;
  form.reset();
  submitBtn.textContent = 'Add task';
}

async function toggleTask(t) {
  try {
    await api(`?id=eq.${t.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: !t.completed })
    });
    setStatus('Task updated.');
    loadTasks();
  } catch (e) {
    setStatus('Could not update task: ' + e.message, true);
  }
}

async function deleteTask(id) {
  try {
    await api(`?id=eq.${id}`, { method: 'DELETE' });
    if (editingId === id) resetForm();
    setStatus('Task deleted.');
    loadTasks();
  } catch (e) {
    setStatus('Could not delete task: ' + e.message, true);
  }
}

form.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const body = {
    title: titleInput.value.trim(),
    description: descInput.value.trim(),
    priority: priorityInput.value
  };
  if (!body.title) { setStatus('Title is required.', true); return; }
  try {
    if (editingId === null) {
      await api('', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify(body)
      });
      setStatus('Task added.');
    } else {
      await api(`?id=eq.${editingId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      setStatus('Task saved.');
    }
    resetForm();
    loadTasks();
  } catch (e) {
    setStatus('Could not save task: ' + e.message, true);
  }
});

async function init() {
  try {
    const res = await fetch('config.json');
    config = await res.json();
    baseUrl = `${config.supabaseUrl}/rest/v1`;
    headers = {
      apikey: config.supabasePublishableKey,
      Authorization: `Bearer ${config.supabasePublishableKey}`
    };
    loadTasks();
  } catch (e) {
    setStatus('Could not load configuration: ' + e.message, true);
  }
}

createColorPickers();
init();
