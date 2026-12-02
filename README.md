# Week planner

A simple week planner that runs in the browser. Plain HTML, CSS and JavaScript, no libraries.

**Try it: https://tdp-dev.github.io/week-planner/**

![The planner showing a sample week](docs/screenshot.png)

## Why I made it

I built a planner like this a while ago and lost the files, so this is the rebuild. I wanted
something I'd actually use to keep classes, work shifts and everything else in one week view,
without making an account anywhere.

## What it does

- Shows a week at a time, Monday to Sunday, with today highlighted
- Add a task by typing under a day and pressing Enter
- Tick tasks off and watch the week's progress bar fill
- Click a task to change its day, time or category, or to delete it
- Drag a task to another day (on a computer)
- Filter by category: Class, Work, Personal, Health
- **Move unfinished tasks to today** with one button when earlier days still have things open
- Saves in your browser, so your week is still there when you come back

On a phone it shows one day at a time with a row of day buttons across the top.

The first time you open it there's a sample week so it isn't an empty page. One click clears it.

## How it's put together

```
index.html            the page
styles.css            how it looks
logic.js              the rules: dates, sorting, progress, roll over
app.js                draws the week and handles clicks, dragging and saving
tests/logic.test.js   tests for logic.js
```

The part I'd point to is the split between `logic.js` and `app.js`. Everything that decides
something (which Monday a date belongs to, what order tasks go in, which tasks roll over) is
in `logic.js`, and none of it touches the page. That means it can be tested without opening
a browser, and `app.js` only has to draw things and listen for clicks.

A few details that took some thought:

- **Dates are stored as text like `2026-12-02`.** JavaScript's built-in date-to-text switches
  to UTC, which gives tomorrow's date if you use it in the evening. Building the text from the
  local date avoids that. There's a test for it.
- **Functions return a new task list instead of changing the old one.** It makes "did this
  change anything it shouldn't have?" easy to test.
- **Color is never the only clue.** Each task shows its category in words next to the color,
  because some of the colors are hard to tell apart for colorblind people.
- **Roll over clears the task's time.** If "9:00 AM" was for Monday, it doesn't mean anything
  on Wednesday.

## Run it

Open `index.html` in a browser. That's it.

To run the tests you need Node 18 or newer (nothing to install):

```bash
node --test
```

## Where your tasks go

They're saved in your browser's local storage on your own device. Nothing is sent to a
server, and there isn't one. Clearing your browser data clears the planner.

## Built with

HTML, CSS and JavaScript. I built this with Claude as a coding partner.

More of my work: [tdp-dev.github.io](https://tdp-dev.github.io)
