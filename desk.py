"""Science desk: build and look after the public page. Needs only Python 3.9 or newer.

  python desk.py build            write index.html from days/, src/ and vendor/
  python desk.py check [--offline] FILE...    check days (skip paper lookups with --offline)
  python desk.py papers [FIELD]   today's new papers for every field, from journals and arXiv (about 8 minutes, arXiv asks for pauses)
  python desk.py learn            fetch everyone's totals and list the questions worth a look

For a personal version (see SKILL.md):
  python desk.py mine [--offline] check the private desks in mine/ and write my-desk.html
  python desk.py brief FILE       what an AI should know before it writes someone's desk, from their saved answers
  python desk.py ready FILE DATE  check a personal day and wrap it for that person's page
"""
import ast, base64, glob, json, math, os, re, sys, time, urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
TOPICS = {"em": "Electricity and magnetism", "qm": "Quantum mechanics", "thermo": "Thermodynamics and statistical mechanics",
          "condensed": "Condensed matter", "materials2d": "2D materials", "lab": "Estimates and measurement"}
LEVELS = ["Starting", "Building", "Solid", "Strong", "Expert"]
AREAS = ("mechanics and waves", "electricity and magnetism", "light", "quantum mechanics",
         "heat and statistics", "condensed matter and materials", "astronomy and space")
KEEP = 30  # days on the page


def path(*parts):
    return os.path.join(ROOT, *parts)


def text(*parts):
    with open(path(*parts), encoding="utf-8") as f:
        return f.read()


def load(*parts):
    return json.loads(text(*parts))


def save(data, *parts):
    with open(path(*parts), "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
        f.write("\n")


def bank():
    return load("src", "bank.json")


# ------------------------------------------------------------------ build
def private_topics():
    if not os.path.exists(path("mine", "about.json")):
        return TOPICS
    about = load("mine", "about.json")
    if not isinstance(about, dict):
        sys.exit("mine/about.json: expected a JSON object")
    topics = about.get("topics", TOPICS)
    if isinstance(topics, list):
        pairs = [(x.get("key"), x.get("name")) for x in topics if isinstance(x, dict)]
        if len(pairs) != len(topics) or not all(isinstance(k, str) for k, _ in pairs) or len(dict(pairs)) != len(pairs):
            sys.exit("mine/about.json: each topic needs a different key and a name")
        topics = dict(pairs)
    if not isinstance(topics, dict) or not 3 <= len(topics) <= 8 or not all(
            isinstance(k, str) and re.fullmatch(r"[a-z][a-z0-9_-]{0,31}", k)
            and isinstance(v, str) and v.strip() for k, v in topics.items()):
        sys.exit("mine/about.json: expected 3 to 8 topics with short lowercase keys and names")
    return topics


ABOUT = {"stage", "start", "minutes", "goals", "interests", "keywords", "project", "share_project", "topics", "focus", "field", "words",
         "courses", "past_projects", "dates", "sure", "avoid", "style", "days", "time", "language", "follow", "updated"}


def private_start(topics):
    """The part of mine/about.json that the page itself uses. What the reader changes on the page wins."""
    if not os.path.exists(path("mine", "about.json")):
        return None
    import journals as j
    a, bad = load("mine", "about.json"), []
    bad += [f"unknown key {k}" for k in a if k not in ABOUT]
    if type(a.get("start", 1)) is not int or not 0 <= a.get("start", 1) <= 4:
        bad.append("start is a whole number from 0 (new to it) to 4 (beyond graduate school)")
    if a.get("minutes", 20) not in (10, 20, 45):
        bad.append("minutes is 10, 20 or 45")
    if not isinstance(a.get("focus", []), list) or [k for k in a.get("focus", []) if k not in topics]:
        bad.append("focus is a list of topic keys out of " + ", ".join(topics))
    if a.get("field") and a["field"] not in j.FIELDS:
        bad.append("field is one of: " + "; ".join(j.FIELDS))
    if type(a.get("share_project", False)) is not bool:
        bad.append("share_project is true or false")
    for k in ("stage", "goals", "interests", "keywords", "project", "words"):
        if not isinstance(a.get(k, ""), str):
            bad.append(f"{k} is one text")
    if bad:
        sys.exit("mine/about.json: PROBLEMS\n- " + "\n- ".join(bad))
    out = {"at": 1, **{k: a[k] for k in ("stage", "start", "minutes", "goals", "interests", "keywords", "focus", "field") if k in a}}
    if a.get("words"):
        out["paperWords"] = a["words"]
    if a.get("share_project") and a.get("project"):
        out.update(project=a["project"], shareProject=True)
    return out


def shares_project():
    return os.path.exists(path("mine", "about.json")) and load("mine", "about.json").get("share_project") is True


def check_consent(day):
    if day.get("interview") and not shares_project():
        sys.exit("PROBLEMS\n- interview is about their project: leave it out, or ask them and set share_project to true in mine/about.json")


def verify_private(html, days, topics):
    """Check the embedded collections before writing the private page."""
    def embedded(name):
        start = f'<script id="{name}" type="application/json">'
        return json.loads(html.split(start, 1)[1].split("</script>", 1)[0])

    if embedded("data") != days or any(not d["date"].endswith("m") for d in days):
        sys.exit("Private page contains unexpected days")
    shared = bank()
    if embedded("desk-bank") != [q for q in shared if q["topic"] in topics]:
        sys.exit("Private page contains unexpected shared questions")
    ids = {q["id"] for q in shared}
    for day in days:
        for q in day["levels"]:
            if q["id"] in ids:
                sys.exit(f"Private question needs a unique id: {q['id']}")
            ids.add(q["id"])
    if TOPICS.keys().isdisjoint(topics):
        # Also catch public prose pasted into a private day. Short labels, units
        # and stock options ("It doubles") can legitimately occur in both.
        def prose(x, key=""):
            if isinstance(x, dict):
                if "url" in x:  # a paper: its title is the same wherever it is cited
                    x = {k: v for k, v in x.items() if k != "title"}
                for k, value in x.items():
                    yield from prose(value, k)
            elif isinstance(x, list):
                for value in x:
                    yield from prose(value, key)
            elif isinstance(x, str) and (key in ("q", "ask", "takeaway", "title") or len(x) >= 40):
                if key not in ("url", "src", "fig", "qfig", "calc", "eq"):
                    yield x

        private = set(prose(days))
        if private.intersection(q["q"] for q in shared) or any(
                private.intersection(prose(load(f))) for f in glob.glob(path("days", "*.json"))):
            sys.exit("Private page repeats shared text. Check the files in mine/.")


def build(out="index.html", mine=False, online=True):
    folder = "mine" if mine else "days"
    files = sorted(glob.glob(path(folder, "????-??-??.json")))[-KEEP:]
    days = [load(f) for f in files]
    topics = private_topics() if mine else TOPICS
    if mine:
        if not files:
            sys.exit("Nothing in mine/ yet. Write mine/YYYY-MM-DD.json by guide/MAKE_DAY.md first.")
        for f, day in zip(files, days):
            day["date"] = os.path.basename(f)[:10] + "m"
            problems, notes = check(day, online=online, private=True, topics=topics)
            if problems:
                sys.exit(f"{os.path.basename(f)}: PROBLEMS\n- " + "\n- ".join(problems))
            for note in notes:
                print("note: " + note)
        if check_picks("mine", "picks.json"):
            sys.exit("PROBLEMS\n- " + "\n- ".join(check_picks("mine", "picks.json")))
    site = load("site.json")
    totals = load("src", "totals.json") if not mine and os.path.exists(path("src", "totals.json")) else None
    extra = {k: load(*f) if os.path.exists(path(*f)) else None for k, f in (
        ("papers", ("src", "papers.json")), ("picks", ("mine", "picks.json") if mine else ("picks.json",)))}
    desk = {**extra, "answers": site.get("answers", ""), "repo": site.get("repo", ""),
            "visits": site.get("visits", ""), "web": site.get("web", ""), "updates": site.get("updates", ""), "figs": {}, "totals": totals}
    if mine:
        for d in days:
            check_consent(d)
        desk.update(topics=topics, repo="", answers="", visits="", web="", updates="", start=private_start(topics))
    for f in sorted(set(re.findall(r"figs/[\w.-]+", json.dumps(days)))):  # one file that also works when downloaded
        with open(path(f), "rb") as h:
            ext = f.rsplit(".", 1)[1]
            desk["figs"][f] = f"data:image/{ {'jpg': 'jpeg', 'svg': 'svg+xml'}.get(ext, ext)};base64," + base64.b64encode(h.read()).decode()

    def js(x):
        return json.dumps(x, ensure_ascii=False).replace("<", "\\u003c")
    questions = [q for q in bank() if q["topic"] in topics]
    fill = {"DESK": js(desk), "KATEX": text("vendor", "katex.min.js"), "SIMS": text("src", "sims.js"), "DATA": js(days), "BANK": js(questions),
            "LEVEL": "\n".join(text("src", f) for f in ("everyone.js", "level.js", "progress.js", "papers.js"))}
    html = re.sub(r"/\*(DESK|KATEX|SIMS|DATA|BANK|LEVEL)\*/", lambda m: fill[m[1]], text("src", "page.html"))
    if mine:
        verify_private(html, days, topics)
    with open(path(out), "w", encoding="utf-8", newline="\n") as f:
        f.write(html)
    print(f"{out}: {len(days)} days, {len(html) / 1e6:.1f} MB")


# ------------------------------------------------------------------ papers
TODAY, BEST = 120, 12  # papers per field with their abstract; the rest of the day keeps title and link


def papers(only=(), seen_file=path("papers_seen.json")):
    """Today's new papers and the interesting ones, for every field, into src/papers.json."""
    import datetime
    import journals as j
    seen = json.load(open(seen_file, encoding="utf-8")) if os.path.exists(seen_file) else {}
    table, order, fields, failed = {}, [], {}, []

    def put(p, full=True):
        k = p["url"]
        if k not in table:
            table[k] = len(order)
            order.append({a: b for a, b in {
                "t": p["title"], "a": full and p["authors"], "j": p["journal"], "d": p["date"], "u": k,
                "x": p.get("arxiv") if p.get("arxiv") != k else "", "s": full and p.get("abstract", "")[:1800],
                "c": p.get("cats") or [], "p": p.get("preprint", "")}.items() if b})
        return table[k]
    wrong = [f for f in only if f not in j.FIELDS]
    if wrong:
        sys.exit(f"Unknown field: {', '.join(wrong)}. Choose from: " + "; ".join(j.FIELDS))
    for f in only or j.FIELDS:
        got = j.today(f, seen=seen)
        fields[f] = {"n": len(got["today"]), "today": [[put(p, i < TODAY), round(p["score"], 1)] for i, p in enumerate(got["today"])], "sources": got["sources"], "best": []}
        failed += [f"{f}, {x['name']}: {x['failed']}" for x in got["sources"] if x.get("failed")]
        try:
            fields[f]["best"] = [[put(p), p["why"]] for p in j.find(f, 60)["new"][:BEST]]
        except Exception as e:
            failed.append(f"{f}, interesting papers: {str(e)[:120]}")
        print(f"{f}: {fields[f]['n']} new, {len(fields[f]['best'])} interesting")
    if not order:
        sys.exit("No source could be read, so src/papers.json was left as it is.\n" + "\n".join(failed))
    save({"date": str(datetime.date.today()), "papers": order, "fields": fields}, "src", "papers.json")
    keep = str(datetime.date.today() - datetime.timedelta(40))
    with open(seen_file, "w", encoding="utf-8") as h:
        json.dump({k: v for k, v in seen.items() if v > keep}, h, indent=0)
    print(f"src/papers.json: {len(order)} papers" + ("\nCould not be read:\n" + "\n".join(failed) if failed else ""))


def check_picks(*where):
    """picks.json: the papers an AI or a person chose from today's list, for what is new in them."""
    where = where or ("picks.json",)
    if not os.path.exists(path(*where)):
        return []
    import journals as j
    x, bad = load(*where), []
    if not re.fullmatch(r"\d{4}-\d\d-\d\d", str(x.get("date"))):
        bad.append("picks.json: date must be YYYY-MM-DD")
    for f, ps in x.get("fields", {}).items():
        if f not in j.FIELDS:
            bad.append(f"picks.json: unknown field {f}")
        for p in ps:
            miss = [k for k in ("title", "url", "journal", "date", "new") if not p.get(k)]
            if miss:
                bad.append(f"picks.json, {f}: {p.get('title', '?')[:50]} has no {', '.join(miss)}")
            if not str(p.get("url", "")).startswith("https://"):
                bad.append(f"picks.json, {f}: the link must start with https://")
            if len(p.get("new", "")) > 320:
                bad.append(f"picks.json, {f}: \"new\" is one or two sentences: {p['title'][:50]}")
    return bad


# ------------------------------------------------------------------ check
def calc(expr):
    """Work out a plain formula such as h/(2*e**2)/1e3. Only numbers, constants and math functions."""
    names = {"h": 6.62607015e-34, "hbar": 1.054571817e-34, "e": 1.602176634e-19, "kB": 1.380649e-23, "me": 9.1093837e-31, "eps0": 8.8541878128e-12,
             "mu0": 1.25663706e-6, "c": 299792458.0, "NA": 6.02214076e23, "g": 9.81, "pi": math.pi}
    fn = {k: getattr(math, k) for k in ("sqrt", "exp", "log", "log10", "sin", "cos", "tan", "atan", "sinh", "cosh", "tanh", "radians")}
    op = {ast.Add: lambda a, b: a + b, ast.Sub: lambda a, b: a - b, ast.Mult: lambda a, b: a * b, ast.Div: lambda a, b: a / b, ast.Pow: lambda a, b: float(a) ** b}

    def go(n):
        if isinstance(n, ast.Expression):
            return go(n.body)
        if isinstance(n, ast.Constant) and type(n.value) in (int, float):
            return n.value
        if isinstance(n, ast.Name) and n.id in names:
            return names[n.id]
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, ast.USub):
            return -go(n.operand)
        if isinstance(n, ast.BinOp) and type(n.op) in op:
            return op[type(n.op)](go(n.left), go(n.right))
        if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id in fn and not n.keywords:
            return fn[n.func.id](*map(go, n.args))
        raise ValueError("not a plain formula")
    return go(ast.parse(expr, mode="eval"))


def arxiv_title(aid):
    req = urllib.request.Request("https://export.arxiv.org/abs/" + aid, headers={"User-Agent": "science-desk/1.0"})
    page = urllib.request.urlopen(req, timeout=20).read().decode("utf-8", "replace")
    m = re.search(r'<meta name="citation_title" content="([^"]*)"', page)
    return m[1] if m else ""


def check(day, online=True, private=False, topics=TOPICS, archive=None):
    """Returns (problems, notes). A day with problems is not published."""
    P, N = [], []
    try:
        if not private:
            area, date = day.get("area"), day.get("date")
            if area not in AREAS:
                P.append("area must be one of " + ", ".join(AREAS))
            if not isinstance(date, str) or not re.fullmatch(r"\d{4}-\d\d-\d\d", date):
                P.append("date must be YYYY-MM-DD")
            elif area in AREAS:
                if archive is None:
                    archive = public_areas()
                for prior in sorted(d for d in archive if d < date)[-3:]:
                    if archive[prior] == area:
                        P.append(f"area {area} already used on {prior}, within the previous three desks")
        for k, n in {"lesson": 0, "levels": 9, "quick": 5, "estimates": 2, "words": 4, "sections": 2, "paper": 0, "reading": 2, "takeaway": 0, "summary": 3}.items():
            if not day.get(k):
                P.append(f"missing {k}")
            elif n and len(day[k]) < n:
                P.append(f"{k}: {len(day[k])}, needs at least {n}")
        iv = day.get("interview")
        if iv is not None and not (isinstance(iv, list) and all(isinstance(x, dict) and all(isinstance(x.get(k), str) and x[k] for k in ("project", "q"))
                                                                and isinstance(x.get("covers"), list) for x in iv)):
            P.append('interview: a list, [{"project": "...", "q": "...", "covers": ["..."]}]')
        for k in ("adapt", "plan") if private else ("interview", "adapt", "plan"):
            if day.get(k):
                P.append(f"{k} is personal and must not be here")
        sims = set(re.findall(r"^SIM\.(\w+)=", text("src", "sims.js"), re.M))

        def walk(x, where=""):
            if isinstance(x, dict):
                if "for" in x:
                    if not re.fullmatch(r"\.lesson\.steps\[\d+\]\.blocks\[\d+\]", where):
                        P.append(f"{where}: fold-outs belong directly in a lesson part and cannot nest")
                    if x["for"] not in ("basic", "deep"):
                        P.append(f"{where}: for must be basic or deep")
                    if not isinstance(x.get("title"), str) or not x["title"].strip():
                        P.append(f"{where}: fold-out needs a title")
                    blocks = x.get("blocks")
                    if not isinstance(blocks, list) or not blocks or not all(
                            isinstance(b, dict) and any(b.get(k) for k in ("p", "h", "eq", "fig", "ul", "ask")) for b in blocks):
                        P.append(f"{where}: fold-out needs a list of lesson blocks")
                if "ask" in x and where.startswith(".lesson.steps["):
                    if x.get("a") not in x.get("options", []) or not x.get("why"):
                        P.append(f"{where}: answer not among the options, or no why")
                for k, v in x.items():
                    if k in ("fig", "qfig") and v:
                        ok = str(v)[4:].split("?")[0] in sims if str(v).startswith("sim:") else re.fullmatch(r"figs/[\w.-]+", str(v)) and os.path.exists(path(v))
                        if not ok:
                            P.append(f"unknown figure {v} at {where}. Animations: {', '.join(sorted(sims))}")
                    elif k == "eq" and where.startswith(".lesson.steps["):
                        if not isinstance(v, str) or not v.strip() or "$" in v or v.count("{") != v.count("}"):
                            P.append(f"{where}: expected an equation with balanced braces and no dollar signs")
                        else:
                            walk(v, f"{where}.eq")
                    elif k not in ("url", "abstract", "eq", "calc"):
                        walk(v, f"{where}.{k}")
            elif isinstance(x, list):
                for i, v in enumerate(x):
                    walk(v, f"{where}[{i}]")
            elif isinstance(x, str):
                t = x.replace("\\$", "")
                if t.count("$$") % 2 or (t.count("$") - 2 * t.count("$$")) % 2:
                    P.append(f"unpaired $ at {where}")
                if re.search(r"[\x00-\x09\x0b-\x1f\ufffd]", x):
                    P.append(f"broken character at {where} (a single backslash in the JSON?)")
        walk(day)

        def number(i, where):
            if not isinstance(i.get("value"), (int, float)) or not (i.get("factor", 0) >= 1 or i.get("tolerance") is not None):
                P.append(f"{where}: needs a value and a factor of at least 1")
                return
            units = i.get("units") or {}
            for u, f in units.items() if isinstance(units, dict) else [(x.get("unit"), x.get("factor")) for x in units if isinstance(x, dict)]:
                a, b = str(u or ""), str(i.get("unit") or "")
                size = {"n": 1e-9, "µ": 1e-6, "μ": 1e-6, "u": 1e-6, "m": 1e-3, "k": 1e3, "M": 1e6, "G": 1e9}
                simple = not re.search(r"[^A-Za-zµμΩ%]", a + b)  # not mm², mm^3 or m/s
                want = size[a[0]] if simple and b and a[1:] == b and a[:1] in size else 1 / size[b[0]] if simple and a and b[1:] == a and b[:1] in size else None
                if not isinstance(f, (int, float)) or f <= 0:
                    P.append(f"{where}: the factor for {a} must be a positive number")
                elif want and abs(f / want - 1) > 0.01:
                    P.append(f"{where}: one {a} is {want:g} {b}, not {f:g}")
            if i.get("calc"):
                try:
                    v = calc(i["calc"])
                    if abs(v - i["value"]) > 0.02 * abs(v):
                        P.append(f"{where}: the formula gives {v:.4g}, not {i['value']}")
                except (ValueError, SyntaxError, ZeroDivisionError, OverflowError, TypeError) as err:
                    P.append(f"{where}: can't work out calc: {err}")
            else:
                N.append(f"{where}: no calc formula, so the number was not recomputed")

        def item(q, where):
            if not q.get("q"):
                P.append(f"{where}: no question text")
            i = q.get("instant") or (q if q.get("type") in ("mc", "number", "order", "plot") else None)
            if not (q.get("ablocks") or q.get("a") or q.get("steps") or (i or {}).get("ablocks")):
                P.append(f"{where}: no explanation")
            if not i:
                return
            ids = [o["id"] for o in i.get("options", [])]
            if i["type"] in ("mc", "plot") and i.get("answer") not in ids:
                P.append(f"{where}: the answer is not one of the options")
            if i["type"] == "order" and sorted(i.get("answer", [])) != sorted(ids):
                P.append(f"{where}: the order does not match the options")
            if i["type"] == "number":
                number(i, where)
        for k in ("quick", "estimates"):
            for i, q in enumerate(day.get(k) or []):
                item(q, f"{k}[{i}]")
        lv = day.get("levels") or []
        for tier, ok in (("easy", (1, 2)), ("medium", (3,)), ("hard", (4, 5))):
            if sum(x.get("level") in ok for x in lv) < 3:
                P.append(f"levels: needs 3 {tier} questions (level {' or '.join(map(str, ok))})")
        if len({x.get("id") for x in lv}) != len(lv):
            P.append("levels: ids must differ")
        for x in lv:
            w = f"levels {x.get('id')}"
            if not (x.get("q") and x.get("why") and x.get("hint") and x.get("topic") in topics):
                P.append(f"{w}: needs q, why, hint and a topic out of {', '.join(topics)}")
            if x.get("type") == "mc":
                if not 0 <= x.get("a", -1) < len(x["options"]) or [i for i, o in enumerate(x["options"]) if not o.get("no")] != [x["a"]]:
                    P.append(f"{w}: exactly the right option has no \"no\" text")
            elif x.get("type") == "number":
                number(x, w)
            else:
                P.append(f"{w}: type must be mc or number, so the page can grade it")
        L = day.get("lesson") or {}
        steps, qz = L.get("steps", []), L.get("quiz", [])
        if L:
            for k in ("id", "topic", "title", "goal", "mins", "recap", "sources"):
                if not L.get(k):
                    P.append(f"lesson: missing {k}")
            if len(steps) < 4 or len(qz) < 4:
                P.append(f"lesson: {len(steps)} parts and {len(qz)} quiz questions, needs at least 4 of each")
            if "sim:" not in json.dumps(steps):
                P.append("lesson: needs at least one animation")
            if len({q.get("id") for q in qz}) != len(qz) or not all(re.fullmatch(r"[a-z0-9]+", str(q.get("id"))) for q in qz):
                P.append("lesson quiz: ids must differ, lower-case letters and digits only")
            for q in qz:
                item(q, f"lesson quiz {q.get('id')}")
                if not isinstance(q.get("step"), int) or not 1 <= q["step"] <= len(steps):
                    P.append(f"lesson quiz {q.get('id')}: step must name the part that teaches it")
        guided = ([day["paper"]] if day.get("paper") else []) + (day.get("reading") or [])
        for it in [i for s in day.get("sections") or [] for i in s.get("items", [])] + guided:
            u = str(it.get("url", ""))
            m = re.match(r"https://arxiv\.org/abs/(\d{4}\.\d{4,5})(?:v\d+)?$", u)
            if not u.startswith("https://"):
                P.append(f"no full link: {it.get('title', '')[:60]}")
            elif m and online:
                try:
                    real = arxiv_title(m[1])
                except Exception as err:
                    N.append(f"could not open {u}: {err}")
                    continue
                a, b = (set(re.findall(r"[a-z]{4,}", re.sub(r"&\w+;", "", t.lower()))) for t in (it.get("title", ""), real))
                if real and len(a & b) < 0.5 * min(len(a), len(b)):  # briefing headlines may be reworded
                    (P if it in guided else N).append(f"{u} is titled \"{real}\", not \"{it.get('title')}\"")
    except (KeyError, TypeError, AttributeError) as err:
        P.append(f"wrong shape: {type(err).__name__} {err}. Compare with days/2026-12-28.json")
    return P, N


# ------------------------------------------------------------------ learn from shared answers
def learn():
    """Fetch the totals, keep a copy for pages that can't fetch them, and list questions worth a look."""
    url = load("site.json").get("answers", "")
    if not url:
        sys.exit("Statistics are not set up yet: collector/SETUP.md")
    with urllib.request.urlopen(url, timeout=60) as r:
        totals = json.loads(r.read())
    if not isinstance(totals.get("q"), dict):
        sys.exit("The collector's answer is not in the expected form.")
    save(totals, "src", "totals.json")
    print(f"{totals.get('answers', 0)} answers, {len(totals['q'])} questions with totals.")
    print("\nWorth a look:\n" + ("\n".join(worth(totals)) or "- nothing yet"))


def worth(totals):
    known, out = {b["id"]: b for b in bank()}, []
    for f in glob.glob(path("days", "*.json")):
        known.update({x["id"]: x for x in load("days", os.path.basename(f)).get("levels", [])})
    for q, t in sorted(totals["q"].items()):
        n, opts = t["n"], known.get(q, {}).get("options", [])
        if n >= 10 and t["r"] / n < 0.3:
            out.append(f"- {q}: {t['r'] / n:.0%} right from {n} first tries. Too hard, unclear, or worth a lesson")
        for i, k in enumerate(t.get("p", [])):
            if n >= 10 and i < len(opts) and opts[i].get("no") and k / n >= 0.4:
                out.append(f"- {q}: {k} of {n} chose \"{opts[i]['t']}\"")
    return out


# ------------------------------------------------------------------ a personal version
def missed(v):
    """The same rule as isWeak on the page."""
    if v.get("kind") not in ("bank", "res"):
        return False
    if v.get("score") is not None:
        return v["score"] in (0, 1)
    return v.get("ok") in (0, False) or v.get("type") == "deep" and v.get("ok") == 1


def brief(file):
    found = {}

    def walk(x):
        if isinstance(x, dict):
            if isinstance(x.get("id"), str) and isinstance(x.get("data"), dict):
                found[x["id"]] = x["data"]
            else:
                for v in x.values():
                    walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)
    with open(file, encoding="utf-8") as f:
        raw = f.read()
    for part in [raw] + raw.splitlines():
        try:
            walk(json.loads(part))
        except ValueError:
            pass
    me = {k: v for k, v in found.get("profile-about", {}).items() if (v or k == "start") and k not in ("kind", "at", "shareProject", "hide", "share", "tier")}
    if not found.get("profile-about", {}).get("shareProject"):
        me.pop("project", None)
    if os.path.exists(path("mine", "about.json")):
        private_start(private_topics())
        # What the reader changed on the page wins over what they said in the interview.
        page = {k: v for k, v in me.items() if k not in ("paperWords", "paperSubs")}
        if me.get("paperWords"):
            page["words"] = me["paperWords"]
        about = load("mine", "about.json")
        if not shares_project():
            page.pop("project", None)
            found = {k: v for k, v in found.items() if not re.search(r"(^|[-:])iv\d", f"{k} {v.get('slot', '')}")}
        hide = ("topics", "share_project") + (() if about.get("share_project") else ("project", "past_projects"))
        me = {**{k: v for k, v in about.items() if k not in hide}, **page}
    print("ABOUT THE READER\n" + (json.dumps(me, ensure_ascii=False) if me else "Nothing given. Assume a first-year student."))
    print("\nLEVEL")
    for k, name in private_topics().items():
        t = found.get("ability-" + k, {}).get("theta")
        print(f"- {name}: {'not measured yet' if t is None else LEVELS[sum(t >= x for x in (-1.5, -0.5, 0.5, 1.5))]}")
    q = {b["id"]: b["q"] for b in bank()}
    q.update({x["id"]: x["q"] for f in glob.glob(path("days", "*.json")) + glob.glob(path("mine", "????-??-??.json")) for x in load(f).get("levels", [])})
    bad = sorted(((v.get("at", 0), k, v) for k, v in found.items() if missed(v)), key=lambda x: -x[0])[:12]
    print("\nRECENTLY MISSED\n" + ("\n".join(f"- {q.get(k[5:]) or v.get('misconception') or '; '.join(map(str, (v.get('missing') or []) + (v.get('wrong') or []))) or v.get('topic')}" for _, k, v in bad) or "- nothing yet"))
    # A lesson title can name a project. The guide keeps projects out of it without consent.
    given = [v["day"] for v in found.values() if v.get("kind") == "day" and isinstance(v.get("day"), dict)] + [load(f) for f in sorted(glob.glob(path("mine", "????-??-??.json")))]
    print("\nLESSONS ALREADY GIVEN\n" + ("\n".join(dict.fromkeys(f"- {d.get('lesson', {}).get('title')}" for d in given)) or "- none"))


def ready(file, date):
    with open(file, encoding="utf-8") as f:
        try:
            day = json.load(f)
        except ValueError as err:
            sys.exit(f"PROBLEMS:\n- not valid JSON: {err}")
    P, N = check(day, private=True, topics=private_topics())
    if P:
        sys.exit("PROBLEMS:\n- " + "\n- ".join(P))
    check_consent(day)
    out = os.path.splitext(os.path.abspath(file))[0] + "-page.json"
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"kind": "day", "at": int(time.time() * 1000), "day": dict(day, date=date + "m")}, f, ensure_ascii=False)
    if os.path.getsize(out) > 250000:
        sys.exit("PROBLEMS:\n- too large for the page (250 KB at most)")
    print("\n".join("note: " + n for n in N))
    print(f"Ready. Save this file as the document progress/day-{date}:\n{out}")


def public_areas():
    return {os.path.basename(f)[:10]: load(f).get("area") for f in glob.glob(path("days", "????-??-??.json"))}


def main():
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8", errors="replace")
    a = sys.argv[1:]
    if a[:1] == ["build"]:
        build()
    elif a[:1] == ["papers"]:
        papers(a[1:])
    elif a[:1] == ["check"]:
        P = check_picks()
        bad = bool(P)
        if P:
            print("PROBLEMS\n- " + "\n- ".join(P))
        online = "--offline" not in a
        if not online:
            print("Offline: skipping paper title lookups.")
        archive, pending = public_areas(), []
        for f in [p for p in a[1:] if p != "--offline"] or sorted(glob.glob(path("days", "*.json"))):
            with open(f, encoding="utf-8") as h:
                day = json.load(h)
            private = os.path.dirname(os.path.abspath(f)) == path("mine")
            pending.append((f, day, private))
            if not private and isinstance(day.get("date"), str):
                archive[day["date"]] = day.get("area")
        for f, day, private in pending:
            P, N = check(day, online=online, private=private, topics=private_topics() if private else TOPICS, archive=archive)
            bad |= bool(P)
            print(f"{os.path.basename(f)}: " + ("PROBLEMS\n- " + "\n- ".join(P) if P else "no problems") + "".join("\n  note: " + n for n in N))
        sys.exit(bad)
    elif a in (["mine"], ["mine", "--offline"]):
        build("my-desk.html", mine=True, online="--offline" not in a)
    elif a == ["learn"]:
        learn()
    elif a[:1] == ["brief"] and len(a) == 2:
        brief(a[1])
    elif a[:1] == ["ready"] and len(a) == 3:
        ready(a[1], a[2])
    else:
        print(__doc__)


if __name__ == "__main__":
    main()
