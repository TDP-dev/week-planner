/* The planner's logic, kept away from the page so it can be tested without a browser.
   Nothing in here touches the DOM or localStorage. Functions take the task list and
   return a new one instead of changing it.

   A task looks like:
   { id: 't1', title: 'Analytics homework', date: '2026-12-02', time: '14:00', category: 'class', done: false }
   Dates are 'YYYY-MM-DD' strings so they sort and compare without any time zone surprises. */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) { module.exports = factory(); }
  else { root.PlannerLogic = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CATEGORIES = [
    { key: 'class', label: 'Class' },
    { key: 'work', label: 'Work' },
    { key: 'personal', label: 'Personal' },
    { key: 'health', label: 'Health' }
  ];
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  function pad(n) { return n < 10 ? '0' + n : String(n); }

  // Date -> '2026-12-02'. Uses the local date on purpose. toISOString() would switch to UTC
  // and give tomorrow's date in the evening.
  function toKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function fromKey(key) {
    var parts = key.split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function addDays(key, count) {
    var date = fromKey(key);
    date.setDate(date.getDate() + count);
    return toKey(date);
  }

  // Monday of the week a date is in
  function weekStart(key) {
    var day = fromKey(key).getDay();          // 0 = Sunday
    return addDays(key, day === 0 ? -6 : 1 - day);
  }

  function weekDays(startKey) {
    var days = [];
    for (var i = 0; i < 7; i += 1) { days.push(addDays(startKey, i)); }
    return days;
  }

  // "Nov 30 to Dec 6, 2026" or "Dec 7 to 13, 2026"
  function weekLabel(startKey) {
    var first = fromKey(startKey);
    var last = fromKey(addDays(startKey, 6));
    var left = MONTHS[first.getMonth()] + ' ' + first.getDate();
    if (first.getFullYear() !== last.getFullYear()) { left += ', ' + first.getFullYear(); }
    var right = (first.getMonth() === last.getMonth() ? '' : MONTHS[last.getMonth()] + ' ') + last.getDate() + ', ' + last.getFullYear();
    return left + ' to ' + right;
  }

  // '14:30' -> '2:30 PM'
  function timeLabel(time) {
    if (!time) { return ''; }
    var parts = time.split(':');
    var hour = Number(parts[0]);
    return ((hour + 11) % 12 + 1) + ':' + parts[1] + (hour < 12 ? ' AM' : ' PM');
  }

  // Tasks with a time come first, earliest first. The rest keep the order they were added in.
  function sortTasks(tasks) {
    return tasks
      .map(function (task, index) { return { task: task, index: index }; })
      .sort(function (a, b) {
        if (a.task.time && b.task.time) { return a.task.time < b.task.time ? -1 : a.task.time > b.task.time ? 1 : a.index - b.index; }
        if (a.task.time) { return -1; }
        if (b.task.time) { return 1; }
        return a.index - b.index;
      })
      .map(function (pair) { return pair.task; });
  }

  // One day's tasks in display order. category is optional ('all' or missing = everything).
  function tasksOn(tasks, key, category) {
    return sortTasks(tasks.filter(function (task) {
      return task.date === key && (!category || category === 'all' || task.category === category);
    }));
  }

  function weekStats(tasks, startKey) {
    var end = addDays(startKey, 6);
    var inWeek = tasks.filter(function (task) { return task.date >= startKey && task.date <= end; });
    return { total: inWeek.length, done: inWeek.filter(function (task) { return task.done; }).length };
  }

  function addTask(tasks, fields, id) {
    var title = String(fields.title || '').trim();
    if (!title) { return tasks; }             // ignore empty titles
    return tasks.concat([{
      id: id,
      title: title,
      date: fields.date,
      time: fields.time || '',
      category: fields.category || 'personal',
      done: false
    }]);
  }

  function updateTask(tasks, id, changes) {
    return tasks.map(function (task) {
      if (task.id !== id) { return task; }
      var copy = {};
      Object.keys(task).forEach(function (k) { copy[k] = task[k]; });
      Object.keys(changes).forEach(function (k) { copy[k] = changes[k]; });
      return copy;
    });
  }

  function toggleTask(tasks, id) {
    return tasks.map(function (task) { return task.id === id ? updateTask([task], id, { done: !task.done })[0] : task; });
  }

  function moveTask(tasks, id, key) { return updateTask(tasks, id, { date: key }); }

  function removeTask(tasks, id) { return tasks.filter(function (task) { return task.id !== id; }); }

  // Unfinished tasks from earlier in this week (before today)
  function unfinishedBefore(tasks, todayKey) {
    var start = weekStart(todayKey);
    return tasks.filter(function (task) { return !task.done && task.date >= start && task.date < todayKey; });
  }

  // Move those unfinished tasks to today. The old time doesn't apply anymore so it gets cleared.
  function rollOver(tasks, todayKey) {
    var late = unfinishedBefore(tasks, todayKey).map(function (task) { return task.id; });
    return tasks.map(function (task) {
      return late.indexOf(task.id) === -1 ? task : updateTask([task], task.id, { date: todayKey, time: '' })[0];
    });
  }

  // A made-up week so the planner isn't empty the first time someone opens it
  function sampleWeek(startKey, todayKey) {
    var rows = [
      [0, '09:00', 'work', 'Work shift'],
      [0, '18:30', 'class', 'Analytics class'],
      [0, '', 'personal', 'Call the dentist'],
      [1, '10:00', 'class', 'Finish case study draft'],
      [1, '17:00', 'health', 'Gym'],
      [1, '', 'personal', 'Laundry'],
      [2, '09:00', 'work', 'Work shift'],
      [2, '14:00', 'class', 'Group project meeting'],
      [2, '19:00', 'personal', 'Team practice'],
      [3, '18:30', 'class', 'Analytics class'],
      [3, '', 'work', 'Send weekly report'],
      [3, '17:00', 'health', 'Gym'],
      [4, '09:00', 'work', 'Work shift'],
      [4, '', 'class', 'Submit case study'],
      [5, '11:00', 'personal', 'Groceries'],
      [5, '', 'health', 'Long run'],
      [6, '', 'personal', 'Plan next week'],
      [6, '16:00', 'class', 'Read chapter 9']
    ];
    return rows.map(function (row, index) {
      var date = addDays(startKey, row[0]);
      return {
        id: 'sample-' + index,
        title: row[3],
        date: date,
        time: row[1],
        category: row[2],
        // most of the earlier days are ticked off, with a couple left to show the roll over button
        done: date < todayKey && index % 4 !== 2
      };
    });
  }

  return {
    CATEGORIES: CATEGORIES, DAY_NAMES: DAY_NAMES, MONTHS: MONTHS,
    toKey: toKey, fromKey: fromKey, addDays: addDays, weekStart: weekStart, weekDays: weekDays,
    weekLabel: weekLabel, timeLabel: timeLabel, sortTasks: sortTasks, tasksOn: tasksOn, weekStats: weekStats,
    addTask: addTask, updateTask: updateTask, toggleTask: toggleTask, moveTask: moveTask, removeTask: removeTask,
    unfinishedBefore: unfinishedBefore, rollOver: rollOver, sampleWeek: sampleWeek
  };
});
