/* The page side of the planner: drawing the week, handling clicks, saving.
   The actual rules (dates, sorting, roll over) are in logic.js. */

(function () {
  'use strict';

  var L = window.PlannerLogic;
  var STORAGE_KEY = 'tp-planner-v1';
  var LONG_DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

  var today = L.toKey(new Date());
  var state = {
    tasks: [],
    sample: false,                 // true while the made-up week is still in there
    week: L.weekStart(today),      // Monday of the week on screen
    filter: 'all',
    selected: today                // which day shows on small screens
  };
  var editingId = null;
  var nextId = Date.now();

  function $(id) { return document.getElementById(id); }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) { node.className = className; }
    if (text !== undefined && text !== null) { node.textContent = text; }
    return node;
  }

  function categoryLabel(key) {
    var match = L.CATEGORIES.filter(function (c) { return c.key === key; })[0];
    return match ? match.label : 'Personal';
  }

  // ---------- saving and loading ----------

  function save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ tasks: state.tasks, sample: state.sample }));
    } catch (e) {
      // private browsing can block storage. The planner still works, it just won't remember.
    }
  }

  function load() {
    var saved = null;
    try { saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY)); } catch (e) { saved = null; }
    if (saved && Array.isArray(saved.tasks)) {
      state.tasks = saved.tasks;
      state.sample = !!saved.sample;
    } else {
      // first visit: fill in the sample week
      state.tasks = L.sampleWeek(state.week, today);
      state.sample = true;
      save();
    }
  }

  function change(newTasks) {
    state.tasks = newTasks;
    save();
    render();
  }

  // ---------- drawing ----------

  function drawBar() {
    $('week-label').textContent = L.weekLabel(state.week);
    $('this-week').hidden = state.week === L.weekStart(today);

    var stats = L.weekStats(state.tasks, state.week);
    $('progress-text').textContent = stats.total ? stats.done + ' of ' + stats.total + ' done' : 'Nothing planned yet';
    $('progress-fill').style.width = stats.total ? Math.round(100 * stats.done / stats.total) + '%' : '0%';

    // roll over only makes sense when you're looking at the current week
    var late = state.week === L.weekStart(today) ? L.unfinishedBefore(state.tasks, today) : [];
    var roll = $('roll-over');
    roll.hidden = late.length === 0;
    roll.textContent = 'Move ' + late.length + ' unfinished ' + (late.length === 1 ? 'task' : 'tasks') + ' to today';

    $('sample-note').hidden = !state.sample;
  }

  function drawFilters() {
    var box = $('filters');
    box.textContent = '';
    [{ key: 'all', label: 'Everything' }].concat(L.CATEGORIES).forEach(function (cat) {
      var button = el('button', 'pill');
      button.type = 'button';
      button.setAttribute('aria-pressed', state.filter === cat.key ? 'true' : 'false');
      button.setAttribute('data-filter', cat.key);
      if (cat.key !== 'all') { button.appendChild(el('span', 'dot cat-' + cat.key)); }
      button.appendChild(document.createTextNode(cat.label));
      box.appendChild(button);
    });
  }

  function drawTabs(days) {
    var box = $('day-tabs');
    box.textContent = '';
    days.forEach(function (key, index) {
      var left = L.tasksOn(state.tasks, key).filter(function (t) { return !t.done; }).length;
      var tab = el('button', 'day-tab' + (key === today ? ' is-today' : ''));
      tab.type = 'button';
      tab.setAttribute('data-day', key);
      tab.setAttribute('aria-pressed', key === state.selected ? 'true' : 'false');
      tab.setAttribute('aria-label', LONG_DAYS[index] + ' ' + L.fromKey(key).getDate() + ', ' + left + ' left');
      tab.appendChild(el('span', 'tab-name', L.DAY_NAMES[index]));
      tab.appendChild(el('span', 'tab-num', L.fromKey(key).getDate()));
      tab.appendChild(el('span', 'tab-left', left ? left + ' left' : ''));
      box.appendChild(tab);
    });
  }

  function taskItem(task) {
    var item = el('li', 'task cat-' + task.category + (task.done ? ' is-done' : ''));
    item.setAttribute('data-id', task.id);
    item.draggable = true;

    var box = el('input');
    box.type = 'checkbox';
    box.checked = task.done;
    box.setAttribute('aria-label', (task.done ? 'Mark not done: ' : 'Mark done: ') + task.title);
    box.setAttribute('data-check', task.id);
    item.appendChild(box);

    var main = el('button', 'task-main');
    main.type = 'button';
    main.setAttribute('data-edit', task.id);
    main.appendChild(el('span', 'task-title', task.title));
    var meta = el('span', 'task-meta');
    if (task.time) { meta.appendChild(el('span', '', L.timeLabel(task.time))); }
    meta.appendChild(el('span', '', categoryLabel(task.category)));
    main.appendChild(meta);
    item.appendChild(main);
    return item;
  }

  function drawWeek(days) {
    var week = $('week');
    week.textContent = '';
    days.forEach(function (key, index) {
      var all = L.tasksOn(state.tasks, key);
      var shown = L.tasksOn(state.tasks, key, state.filter);
      var done = all.filter(function (t) { return t.done; }).length;

      var day = el('section', 'day' + (key === today ? ' is-today' : '') + (key === state.selected ? ' is-selected' : ''));
      day.setAttribute('data-date', key);
      day.setAttribute('aria-label', LONG_DAYS[index] + ', ' + L.MONTHS[L.fromKey(key).getMonth()] + ' ' + L.fromKey(key).getDate());

      var head = el('header', 'day-head');
      head.appendChild(el('span', 'day-name', key === today ? LONG_DAYS[index] + ', today' : LONG_DAYS[index]));
      head.appendChild(el('span', 'day-num', L.fromKey(key).getDate()));
      head.appendChild(el('span', 'day-count', all.length ? done + ' of ' + all.length : ''));
      day.appendChild(head);

      var list = el('ul', 'tasks');
      shown.forEach(function (task) { list.appendChild(taskItem(task)); });
      day.appendChild(list);
      if (!shown.length) {
        day.appendChild(el('p', 'empty', all.length ? 'Nothing in this category.' : 'Nothing planned.'));
      }

      var form = el('form', 'add');
      form.setAttribute('data-add', key);
      var input = el('input');
      input.type = 'text';
      input.maxLength = 120;
      input.placeholder = 'Add a task';
      input.setAttribute('aria-label', 'Add a task for ' + LONG_DAYS[index]);
      input.autocomplete = 'off';
      form.appendChild(input);
      day.appendChild(form);

      week.appendChild(day);
    });
  }

  function render() {
    var days = L.weekDays(state.week);
    if (days.indexOf(state.selected) === -1) { state.selected = days.indexOf(today) !== -1 ? today : days[0]; }
    drawBar();
    drawFilters();
    drawTabs(days);
    drawWeek(days);
  }

  // After the week is redrawn the old elements are gone, so put the keyboard focus back by hand.
  function focusOn(selector) {
    var target = document.querySelector(selector);
    if (target) { target.focus(); }
  }

  // ---------- editor pop-up ----------

  var editor = $('editor');

  function openEditor(id) {
    var task = state.tasks.filter(function (t) { return t.id === id; })[0];
    if (!task) { return; }
    editingId = id;
    $('edit-title').value = task.title;
    $('edit-date').value = task.date;
    $('edit-time').value = task.time;
    $('edit-category').value = task.category;
    editor.showModal();
    $('edit-title').focus();
  }

  function closeEditor(focusId) {
    editor.close();
    editingId = null;
    if (focusId) { focusOn('[data-edit="' + focusId + '"]'); }
  }

  L.CATEGORIES.forEach(function (cat) { $('edit-category').appendChild(new Option(cat.label, cat.key)); });

  $('editor-form').addEventListener('submit', function (event) {
    event.preventDefault();
    var id = editingId;
    var title = $('edit-title').value.trim();
    var date = $('edit-date').value;
    if (!title || !date) { return; }
    var tasks = L.updateTask(state.tasks, id, {
      title: title, date: date, time: $('edit-time').value, category: $('edit-category').value
    });
    // if the task moved to another week, follow it there
    state.week = L.weekStart(date);
    state.selected = date;
    editor.close();
    editingId = null;
    change(tasks);
    focusOn('[data-edit="' + id + '"]');
  });

  $('edit-cancel').addEventListener('click', function () { closeEditor(editingId); });

  $('edit-delete').addEventListener('click', function () {
    var id = editingId;
    var date = $('edit-date').value;
    editor.close();
    editingId = null;
    change(L.removeTask(state.tasks, id));
    focusOn('[data-add="' + date + '"] input');
  });

  // ---------- clicks, typing and dragging ----------

  document.addEventListener('click', function (event) {
    var filter = event.target.closest('[data-filter]');
    if (filter) {
      state.filter = filter.getAttribute('data-filter');
      render();
      focusOn('[data-filter="' + state.filter + '"]');
      return;
    }
    var tab = event.target.closest('[data-day]');
    if (tab) {
      state.selected = tab.getAttribute('data-day');
      render();
      focusOn('[data-day="' + state.selected + '"]');
      return;
    }
    var edit = event.target.closest('[data-edit]');
    if (edit) { openEditor(edit.getAttribute('data-edit')); }
  });

  document.addEventListener('change', function (event) {
    var id = event.target.getAttribute && event.target.getAttribute('data-check');
    if (!id) { return; }
    change(L.toggleTask(state.tasks, id));
    focusOn('[data-check="' + id + '"]');
  });

  document.addEventListener('submit', function (event) {
    var date = event.target.getAttribute('data-add');
    if (!date) { return; }
    event.preventDefault();
    var input = event.target.querySelector('input');
    nextId += 1;
    // new tasks take the category you're filtering by, otherwise Personal
    var category = state.filter === 'all' ? 'personal' : state.filter;
    change(L.addTask(state.tasks, { title: input.value, date: date, category: category }, 't' + nextId));
    focusOn('[data-add="' + date + '"] input');
  });

  $('prev-week').addEventListener('click', function () { shiftWeek(-7); });
  $('next-week').addEventListener('click', function () { shiftWeek(7); });
  $('this-week').addEventListener('click', function () {
    state.week = L.weekStart(today);
    state.selected = today;
    render();
    focusOn('#next-week');
  });

  function shiftWeek(days) {
    state.week = L.addDays(state.week, days);
    state.selected = L.addDays(state.selected, days);   // stay on the same weekday
    render();
  }

  $('roll-over').addEventListener('click', function () {
    state.selected = today;
    change(L.rollOver(state.tasks, today));
    focusOn('[data-add="' + today + '"] input');
  });

  $('clear-sample').addEventListener('click', function () {
    state.sample = false;
    change([]);
    focusOn('[data-add="' + state.selected + '"] input');
  });

  // drag a task onto another day (desktop only, phones use the editor's Day field)
  var draggedId = null;
  document.addEventListener('dragstart', function (event) {
    var item = event.target.closest && event.target.closest('.task');
    if (!item) { return; }
    draggedId = item.getAttribute('data-id');
    item.classList.add('is-dragging');
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', draggedId);
  });
  document.addEventListener('dragend', function () {
    draggedId = null;
    Array.prototype.forEach.call(document.querySelectorAll('.is-dragging, .is-drop'), function (node) {
      node.classList.remove('is-dragging', 'is-drop');
    });
  });
  document.addEventListener('dragover', function (event) {
    var day = event.target.closest && event.target.closest('.day');
    if (!day || !draggedId) { return; }
    event.preventDefault();   // without this the browser won't allow a drop
    Array.prototype.forEach.call(document.querySelectorAll('.is-drop'), function (node) { if (node !== day) { node.classList.remove('is-drop'); } });
    day.classList.add('is-drop');
  });
  document.addEventListener('drop', function (event) {
    var day = event.target.closest && event.target.closest('.day');
    if (!day || !draggedId) { return; }
    event.preventDefault();
    var id = draggedId;
    draggedId = null;
    change(L.moveTask(state.tasks, id, day.getAttribute('data-date')));
  });

  // ---------- start ----------

  load();
  render();
})();
