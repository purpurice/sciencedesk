---
name: science-desk
description: Make and update someone's own science desk, a private page with daily lessons, animations, quizzes and new papers in their field, built around their studies and projects. Use for make my science desk, make today's desk, a desk every day, change my desk.
---

# Your own science desk

The [public page](https://purpurice.github.io/sciencedesk/) is the same for everyone. This makes a private one that the person's own AI writes for them. It works with Codex, Claude Code, Gemini CLI, Cursor or any agent that can edit files and run Python 3.9 or newer (`python`, `py` or `python3`).

**Where to work.** Get the files with `git clone --depth 1 https://github.com/purpurice/sciencedesk`, or download and unpack `https://github.com/purpurice/sciencedesk/archive/refs/heads/main.zip`. Put them in a folder of the person's own, such as `science-desk` in their home folder, and run everything there. Next time run `git pull` first. `mine/` holds their answers and desks: never commit, delete or overwrite it. If you can't get the files or can't run Python, use the last part, "In a chat without files".

**Never do this:** put anything unpublished or confidential in a desk or in `mine/`: results, sample details, recipes, student records. Follow the rules of the person's group and university, also on which AI tools they allow. Publish or share a desk only when the person asks.

**Start from a blank page.** Use only what the person tells you here. Leave out what you remember about them, other chats and other files on the computer, unless they ask you to use those. The files in `days/` are for the public page: take the format from them, never the topics.

## First time: a short interview

If `mine/about.json` is missing, ask first. Three rounds at most, a few questions each, in a friendly tone. Say that every question can be skipped, and in one line why you ask.

1. **You.** Year of school or career stage. Courses taken, and being taken now. What they feel sure about, and what they avoid.
2. **Your work.** First say: "Leave out anything unpublished or confidential that you don't want in a file or sent to your AI." Then: projects now (the question, their own part, methods and instruments), earlier projects and what they still want to understand from them, goals and dates (an exam, a talk, a new project, curiosity).
3. **Your desk.** How they like to learn: pictures, worked numbers, derivations, code, reading papers. Minutes a day, which days, what time, which language. Their field, words to look for in new papers, and groups or journals they follow.

Write the answers to `mine/about.json`, read it back in a few lines, and correct what they correct. `mine/` is private and never committed.

```json
{
 "stage": "second-year undergraduate", "start": 1, "minutes": 20,
 "courses": ["calculus", "first-year physics"],
 "sure": ["Newton's laws"], "avoid": ["anything with entropy"],
 "project": "One paragraph on what they work on now, in their words.",
 "share_project": false,
 "past_projects": ["A pendulum clock for a school fair. Still wants to know why it ran slow in summer."],
 "goals": "pass the thermodynamics exam", "dates": ["2027-02-10 thermodynamics exam"],
 "interests": "clocks, weather", "keywords": "heat, waves", "style": ["pictures", "worked numbers"],
 "field": "earth and climate", "words": "heat waves, jet stream", "follow": ["Nature Geoscience"],
 "days": "weekdays", "time": "07:30", "language": "English",
 "topics": [{"key": "thermo", "name": "Thermodynamics and statistical mechanics"},
            {"key": "climate", "name": "Climate physics"}, {"key": "waves", "name": "Waves"}],
 "focus": ["thermo"], "updated": "2026-12-29"
}
```

This is an invented person: replace everything, and leave out what they skipped.

- `start`: 0 new to it, 1 first university courses, 2 upper-level courses, 3 graduate school, 4 beyond. `minutes`: 10, 20 or 45.
- `topics`: 3 to 8 of their own, in any field of science or engineering, each with a short lowercase key. Keep a default key (`em`, `qm`, `thermo`, `condensed`, `materials2d`, `lab`) only if they want the shared practice questions on it. Without `topics` they get the six physics topics. `focus` uses these keys.
- `field`: the nearest one from `python journals.py --fields`, spelled exactly like there. Someone who says biophysics gets `biophysics and biology`.
- `share_project`: ask. True only if they agree that their projects appear in the desk: in its texts, in the page file, and to the AI they use on the page. Otherwise false, and their projects only guide which topics you choose. The program can't catch project details in a lesson, so read the day once for that. Without the yes, the page hides its project fields and ignores a project saved there earlier. To change it, change this file and build again.

## Make a desk

1. **What changed?** If they have used the page, ask for the file from **Make it yours > Save progress to a file**, put it in `mine/`, and run `python desk.py brief mine/THAT-FILE.json`. It lists their level, what they missed and the lessons they had.
2. **Papers.** `python desk.py papers "their field"` (add a second field in quotes if they want one). For a list you can read: `python journals.py today "their field" --words "their, words" --seen mine/papers_seen.json`.
   - **New today:** the newest arXiv listing and what the journals added in the last ten days, without what was listed before. The very first run takes only the last two days of the journals, and a second run on the same day shows the same list. The abstracts are in `src/papers.json`, key `s`. Read them and pick the few that matter to this person because something in them is new. Write them to `mine/picks.json` with one line on what is new: `{"date": "2026-12-29", "by": "your AI", "fields": {"condensed matter": [{"title": "...", "url": "https://...", "journal": "Physical Review X", "date": "2026-12-28", "new": "One or two sentences."}]}}`. That is your judgement from the abstract, so never write more than it says. If little matches their words, search arXiv for those words over the last 30 days. Such papers may go in too, with their real date.
   - **Interesting, any age:** `python journals.py best "their field"`. Keep these apart from the new ones.
   - Look for papers yourself too, also from groups and journals they named. Open each one before you use it.
3. **Write** `mine/DATE.json` (DATE like 2026-12-29) by `guide/MAKE_DAY.md`, with its part "For one person".
4. **Check and build:** `python desk.py mine`. Fix every problem it lists and run it again. It writes `my-desk.html`.
5. **Give them the page, without being asked:**
   - **Your tools can publish an artifact** (Claude Code, Cowork and some Claude chats): do the part "A page on claude.ai" below right away. They get a link that opens on a phone too.
   - **You can only show a file in the chat:** show `my-desk.html`.
   - **Neither:** tell them to open `my-desk.html` on their computer, always in the same browser. Their answers stay in that browser.

The first session ends with a real first desk, not with a plan.

**Every day:** if your app can schedule tasks, schedule "Make a desk" for their days and time. If it can't, say so, and that "make today's desk" is all they need to say.

**Change my desk:** edit `mine/about.json` and build again. What they changed on the page itself wins over the file. About once a month, or when one of their dates has passed, ask one short question about what is new.

## A page on claude.ai

The default wherever you have a tool that publishes artifact files. Asking for a desk is the go-ahead for this private page, and only for that: never share it or change who can open it. If publishing is refused, give them `my-desk.html` and say why.

**First time**

1. Publish `my-desk.html` as `index.html` of a new artifact named "My science desk", icon "book". It starts private to them.
2. If you can declare capabilities, declare `{"db": {"rules": [{"path": "", "read": "owner", "write": "owner"}]}, "sample": {}, "user": {}, "downloads": {}}`. Then their answers are saved with the page and Claude can grade on it. Without it the page still works, but answers stay in one browser.
3. If you have the database tools (`db_write_files`), save `mine/about.json` as document `about` in the collection `setup`, and each `mine/DATE.json` as document `DATE`. A later chat may start on an empty computer, and this is how it finds them. Never put `about.json` among the page's files: they go along when a page is shared.
4. Give them the link in one line, and tell them to say "make today's desk" in any new chat.

**Next desk**

1. Find the page: the link they give you, or the artifact named "My science desk" in their list. Never make a second one.
2. If `mine/` is empty, fetch the collection `setup` back into it. If that is empty too, ask for the interview again.
3. Save the documents of the collection `progress` to a file in `mine/` and run `python desk.py brief` on it.
4. Make the desk, publish `my-desk.html` over the same artifact, and save the new day in `setup`. Their answers stay.

## In a chat without files: ChatGPT, Gemini, Claude, Copilot

No setup. On the [public page](https://purpurice.github.io/sciencedesk/), **A lesson just for me** copies a request to paste into the chat, and takes the reply back. For a desk about their own projects, paste this into any chat:

> Interview me in three short rounds before you teach me anything: my year and courses, my projects now and before, my goals and how I like to learn. I can skip any question. Use only my answers, not what you remember about me. Then teach me one 15-minute lesson that fits, with one worked number and a sketch, followed by three easy, three medium and three hard questions, one at a time. Tell me what is uncertain, and open every paper you name.
