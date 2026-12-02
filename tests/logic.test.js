// Tests for logic.js. Run from the repo root with:  node --test
// Uses the test runner that comes with Node, so there's nothing to install.

const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

const task = (id, date, extra = {}) => ({ id, title: id, date, time: '', category: 'personal', done: false, ...extra });

test('toKey uses the local date, even late in the evening', () => {
  assert.equal(L.toKey(new Date(2026, 11, 2, 23, 30)), '2026-12-02');
});

test('addDays crosses month and year ends', () => {
  assert.equal(L.addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(L.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(L.addDays('2026-03-01', -1), '2026-02-28');
});

test('weekStart is always the Monday', () => {
  assert.equal(L.weekStart('2026-12-02'), '2026-11-30');   // a Wednesday
  assert.equal(L.weekStart('2026-11-30'), '2026-11-30');   // already Monday
  assert.equal(L.weekStart('2026-12-06'), '2026-11-30');   // Sunday belongs to the week before it
});

test('weekDays gives seven days in a row', () => {
  const days = L.weekDays('2026-11-30');
  assert.equal(days.length, 7);
  assert.equal(days[0], '2026-11-30');
  assert.equal(days[6], '2026-12-06');
});

test('weekLabel handles weeks inside a month and across months and years', () => {
  assert.equal(L.weekLabel('2026-12-07'), 'Dec 7 to 13, 2026');
  assert.equal(L.weekLabel('2026-11-30'), 'Nov 30 to Dec 6, 2026');
  assert.equal(L.weekLabel('2026-12-28'), 'Dec 28, 2026 to Jan 3, 2027');
});

test('timeLabel turns 24 hour times into AM and PM', () => {
  assert.equal(L.timeLabel('09:00'), '9:00 AM');
  assert.equal(L.timeLabel('14:30'), '2:30 PM');
  assert.equal(L.timeLabel('00:15'), '12:15 AM');
  assert.equal(L.timeLabel('12:00'), '12:00 PM');
  assert.equal(L.timeLabel(''), '');
});

test('timed tasks come first in time order, the rest keep their order', () => {
  const tasks = [task('no time A', 'd'), task('late', 'd', { time: '18:00' }), task('no time B', 'd'), task('early', 'd', { time: '08:00' })];
  assert.deepEqual(L.sortTasks(tasks).map(t => t.id), ['early', 'late', 'no time A', 'no time B']);
});

test('tasksOn picks one day and can filter by category', () => {
  const tasks = [task('a', '2026-12-01', { category: 'work' }), task('b', '2026-12-01'), task('c', '2026-12-02')];
  assert.deepEqual(L.tasksOn(tasks, '2026-12-01').map(t => t.id), ['a', 'b']);
  assert.deepEqual(L.tasksOn(tasks, '2026-12-01', 'work').map(t => t.id), ['a']);
  assert.deepEqual(L.tasksOn(tasks, '2026-12-01', 'all').map(t => t.id), ['a', 'b']);
});

test('weekStats only counts tasks inside the week', () => {
  const tasks = [task('a', '2026-11-30', { done: true }), task('b', '2026-12-06'), task('next week', '2026-12-07', { done: true })];
  assert.deepEqual(L.weekStats(tasks, '2026-11-30'), { total: 2, done: 1 });
});

test('addTask trims the title and ignores empty ones', () => {
  const added = L.addTask([], { title: '  Buy milk  ', date: '2026-12-02' }, 't1');
  assert.equal(added.length, 1);
  assert.equal(added[0].title, 'Buy milk');
  assert.equal(added[0].category, 'personal');
  assert.equal(L.addTask([], { title: '   ', date: '2026-12-02' }, 't2').length, 0);
});

test('changing a task never changes the original list', () => {
  const original = [task('a', '2026-12-01')];
  const toggled = L.toggleTask(original, 'a');
  const moved = L.moveTask(original, 'a', '2026-12-03');
  assert.equal(original[0].done, false);
  assert.equal(original[0].date, '2026-12-01');
  assert.equal(toggled[0].done, true);
  assert.equal(moved[0].date, '2026-12-03');
  assert.equal(L.removeTask(original, 'a').length, 0);
  assert.equal(original.length, 1);
});

test('rollOver moves unfinished tasks from earlier this week to today', () => {
  const today = '2026-12-02';   // Wednesday
  const tasks = [
    task('monday, not done', '2026-11-30', { time: '09:00' }),
    task('tuesday, done', '2026-12-01', { done: true }),
    task('last week, not done', '2026-11-27'),
    task('today', today),
    task('friday', '2026-12-04')
  ];
  assert.deepEqual(L.unfinishedBefore(tasks, today).map(t => t.id), ['monday, not done']);
  const rolled = L.rollOver(tasks, today);
  const byId = Object.fromEntries(rolled.map(t => [t.id, t]));
  assert.equal(byId['monday, not done'].date, today);
  assert.equal(byId['monday, not done'].time, '');           // old time is cleared
  assert.equal(byId['tuesday, done'].date, '2026-12-01');    // finished tasks stay put
  assert.equal(byId['last week, not done'].date, '2026-11-27');
  assert.equal(byId['friday'].date, '2026-12-04');
});

test('the sample week fills every day and leaves something to roll over midweek', () => {
  const sample = L.sampleWeek('2026-11-30', '2026-12-02');
  L.weekDays('2026-11-30').forEach(day => assert.ok(L.tasksOn(sample, day).length >= 2, day));
  assert.ok(L.unfinishedBefore(sample, '2026-12-02').length >= 1);
  assert.equal(new Set(sample.map(t => t.id)).size, sample.length);
});
