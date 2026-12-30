#!/usr/bin/env python3
"""Papers for a field, from the journals and from arXiv. Two lists:

  python journals.py today "condensed matter" [--words "spin waves,magnon"] [--seen FILE] [--n 30] [--json out.json]
      TODAY: the newest arXiv listing and recent journal papers not listed before, like going through
      arXiv, Nature, PRL, PRB and the rest that day, sorted for the reader.
  python journals.py best "condensed matter" [--days 21] [--words ...] [--skip FOLDER] [--n 12] [--json out.json]
      INTERESTING, whatever the age: ordered by journal and citations.
  python journals.py --fields

arXiv: the day's own listing pages. Journals: the open index OpenAlex
(openalex.org, data CC0). Standard library only, no key needed.

TODAY is sorted by your words, journal and main subject together. Software cannot
see what is novel: in a test, abstracts that say "first" or "unexpected" were
cited hardly more than others. So someone, or an AI, reads the abstracts in
"today" and picks; the rest of the day stays below the picks.
--seen FILE remembers what was listed, so a paper that reaches the index a few
days late is still new once, and nothing is listed twice.
--skip FOLDER leaves out papers whose link is in a .json file there.
"""
import datetime as dt, glob, html, json, math, re, sys, time, unicodedata, urllib.parse, urllib.request

API = "https://api.openalex.org/works?"
ARXIV = "S4306400194"
# name: (ISSN, weight). 3 = a few papers from all of science, 2 = the selective
# journals of a field, 1.5 = letters and large selective journals, 1 = the rest.
J = {
 "Nature": ("0028-0836", 3), "Science": ("0036-8075", 3), "Cell": ("0092-8674", 3),
 "Nature Physics": ("1745-2473", 2), "Nature Materials": ("1476-1122", 2), "Nature Nanotechnology": ("1748-3387", 2),
 "Nature Electronics": ("2520-1131", 2), "Nature Photonics": ("1749-4885", 2), "Nature Astronomy": ("2397-3366", 2),
 "Nature Chemistry": ("1755-4330", 2), "Nature Synthesis": ("2731-0582", 2), "Nature Catalysis": ("2520-1158", 2),
 "Nature Energy": ("2058-7546", 2), "Nature Biotechnology": ("0733-222X", 2), "Nature Methods": ("1548-7091", 2),
 "Nature Chemical Biology": ("1552-4450", 2), "Nature Structural & Molecular Biology": ("1545-9985", 2),
 "Nature Geoscience": ("1752-0894", 2), "Nature Climate Change": ("1758-678X", 2),
 "Nature Machine Intelligence": ("2522-5839", 2), "Nature Computational Science": ("2662-8457", 2),
 "Nature Sensors": ("3059-4499", 2), "Nature Communications": ("2041-1723", 1.5),
 "Science Advances": ("2375-2548", 1.5), "Science Robotics": ("2470-9476", 2),
 "Proceedings of the National Academy of Sciences": ("0027-8424", 1.5), "Communications Physics": ("2399-3650", 1),
 "Communications Materials": ("2662-4443", 1), "npj Quantum Materials": ("2397-4648", 1),
 "npj 2D Materials and Applications": ("2397-7132", 1), "npj Computational Materials": ("2057-3960", 1),
 "npj Quantum Information": ("2056-6387", 1), "npj Spintronics": ("2948-2119", 1),
 "Physical Review Letters": ("0031-9007", 1.5), "Physical Review X": ("2160-3308", 2),
 "PRX Quantum": ("2691-3399", 2), "PRX Energy": ("2768-5608", 2), "PRX Life": ("2835-8279", 2),
 "Physical Review A": ("2469-9926", 1), "Physical Review C": ("2469-9985", 1), "Physical Review D": ("2470-0010", 1),
 "Physical Review E": ("2470-0045", 1), "Physical Review Research": ("2643-1564", 1),
 "Physical Review Materials": ("2475-9953", 1), "Physical Review Applied": ("2331-7019", 1),
 "Physical Review Fluids": ("2469-990X", 1), "Nano Letters": ("1530-6984", 1), "ACS Nano": ("1936-0851", 1),
 "Advanced Materials": ("0935-9648", 1.5), "Advanced Functional Materials": ("1616-301X", 1),
 "2D Materials": ("2053-1583", 1), "Applied Physics Letters": ("0003-6951", 1), "SciPost Physics": ("2542-4653", 1),
 "Quantum": ("2521-327X", 1), "Quantum Science and Technology": ("2058-9565", 1), "Optica": ("2334-2536", 1),
 "Light: Science & Applications": ("2047-7538", 1), "Laser & Photonics Review": ("1863-8880", 1),
 "ACS Photonics": ("2330-4022", 1), "Optics Letters": ("0146-9592", 1), "Optics Express": ("1094-4087", 1),
 "The Astrophysical Journal": ("0004-637X", 1), "The Astrophysical Journal Letters": ("2471-4259", 1.5),
 "Astronomy and Astrophysics": ("0004-6361", 1),
 "Monthly Notices of the Royal Astronomical Society": ("0035-8711", 1),
 "Journal of High Energy Physics": ("1029-8479", 1), "Physics Letters B": ("0370-2693", 1),
 "The European Physical Journal C": ("1434-6044", 1),
 "Journal of Cosmology and Astroparticle Physics": ("1475-7516", 1),
 "Classical and Quantum Gravity": ("0264-9381", 1), "Journal of Fluid Mechanics": ("0022-1120", 1),
 "Physics of Fluids": ("1070-6631", 1), "Nuclear Fusion": ("0029-5515", 1), "Physics of Plasmas": ("1070-664X", 1),
 "Biophysical Journal": ("0006-3495", 1), "eLife": ("2050-084X", 1), "PLoS Computational Biology": ("1553-734X", 1),
 "Journal of the American Chemical Society": ("0002-7863", 1),
 "Angewandte Chemie International Edition": ("1433-7851", 1), "Chemical Science": ("2041-6520", 1),
 "Journal of Chemical Theory and Computation": ("1549-9618", 1), "The Journal of Chemical Physics": ("0021-9606", 1),
 "IEEE Electron Device Letters": ("0741-3106", 1), "IEEE Transactions on Electron Devices": ("0018-9383", 1),
 "IEEE Journal of Solid-State Circuits": ("0018-9200", 1), "Annals of Mathematics": ("0003-486X", 3),
 "Inventiones mathematicae": ("0020-9910", 3), "Journal of the American Mathematical Society": ("0894-0347", 3),
 "Duke Mathematical Journal": ("0012-7094", 2), "Acta Mathematica": ("0001-5962", 3),
 "Communications on Pure and Applied Mathematics": ("0010-3640", 1), "Geophysical Research Letters": ("0094-8276", 1),
 "Earth and Planetary Science Letters": ("0012-821X", 1), "Journal of Climate": ("0894-8755", 1),
 "Reviews of Modern Physics": ("0034-6861", 1), "Nature Reviews Physics": ("2522-5820", 1),
 "Nature Reviews Materials": ("2058-8437", 1), "Reports on Progress in Physics": ("0034-4885", 1),
 "Chemical Reviews": ("0009-2665", 1), "Physical Review B": ("2469-9950", 1), "Chaos": ("1054-1500", 1),
}
GENERAL = [
   "Nature", "Science", "Nature Communications", "Science Advances",
   "Proceedings of the National Academy of Sciences"]
PHYS = GENERAL + [
   "Physical Review Letters", "Physical Review X", "Physical Review Research", "Nature Physics",
   "Communications Physics", "Reviews of Modern Physics", "Nature Reviews Physics",
   "Reports on Progress in Physics"]
# field: (OpenAlex subfields, journals)
FIELDS = {
 "condensed matter": ("3104 2504 2505", PHYS + [
   "Physical Review B", "Physical Review Materials", "Physical Review Applied", "Nature Materials",
   "Nature Nanotechnology", "Nature Electronics", "Nature Reviews Materials", "Nano Letters", "ACS Nano",
   "Advanced Materials", "2D Materials", "Applied Physics Letters", "npj Quantum Materials",
   "npj 2D Materials and Applications", "npj Computational Materials", "npj Spintronics",
   "Communications Materials", "SciPost Physics"]),
 "quantum and atoms": ("3107", PHYS + [
   "PRX Quantum", "Physical Review A", "Physical Review Applied", "npj Quantum Information", "Quantum",
   "Quantum Science and Technology", "Nature Photonics", "SciPost Physics"]),
 "optics and photonics": ("3107 2504 2208", PHYS + [
   "Nature Photonics", "Optica", "Light: Science & Applications", "Laser & Photonics Review", "ACS Photonics",
   "Optics Letters", "Optics Express", "Physical Review Applied", "Physical Review A", "Applied Physics Letters"]),
 "materials and applied physics": ("2505 2504 3104 2208 2211", PHYS + [
   "Nature Materials", "Nature Nanotechnology", "Nature Electronics", "Nature Energy", "Nature Synthesis",
   "Nature Reviews Materials", "PRX Energy", "Physical Review Materials", "Physical Review Applied",
   "Nano Letters", "ACS Nano", "Advanced Materials", "Advanced Functional Materials", "Applied Physics Letters",
   "npj Computational Materials", "Communications Materials"]),
 "astronomy and space": ("3103 1912", PHYS + [
   "Nature Astronomy", "The Astrophysical Journal", "The Astrophysical Journal Letters",
   "Astronomy and Astrophysics", "Monthly Notices of the Royal Astronomical Society", "Physical Review D",
   "Journal of Cosmology and Astroparticle Physics"]),
 "particles and nuclei": ("3106", PHYS + [
   "Physical Review D", "Physical Review C", "Journal of High Energy Physics", "Physics Letters B",
   "The European Physical Journal C"]),
 "gravity and cosmology": ("3103 3106", PHYS + [
   "Nature Astronomy", "Physical Review D", "Classical and Quantum Gravity",
   "Journal of Cosmology and Astroparticle Physics", "The Astrophysical Journal Letters",
   "Journal of High Energy Physics"]),
 "statistical and nonlinear physics": ("3109 2611", PHYS + [
   "Physical Review E", "Chaos", "SciPost Physics"]),
 "fluids and plasma": ("2206 3106 3109 2210", PHYS + [
   "Physical Review Fluids", "Journal of Fluid Mechanics", "Physics of Fluids", "Nuclear Fusion",
   "Physics of Plasmas", "Physical Review E"]),
 "biophysics and biology": ("1304 1312 1315 1307 1311", GENERAL + [
   "Cell", "Nature Physics", "Physical Review Letters", "PRX Life", "Nature Methods", "Nature Biotechnology",
   "Nature Chemical Biology", "Nature Structural & Molecular Biology", "Biophysical Journal", "eLife",
   "PLoS Computational Biology"]),
 "chemistry": ("1602 1603 1604 1605 1606 1607 2505", GENERAL + [
   "Nature Chemistry", "Nature Synthesis", "Nature Catalysis", "Nature Energy", "Chemical Reviews",
   "Journal of the American Chemical Society", "Angewandte Chemie International Edition", "Chemical Science",
   "Journal of Chemical Theory and Computation", "The Journal of Chemical Physics"]),
 "electrical engineering": ("2208 2207 1708 1705 2504", GENERAL + [
   "Nature Electronics", "Nature Sensors", "IEEE Electron Device Letters", "IEEE Transactions on Electron Devices",
   "IEEE Journal of Solid-State Circuits", "Applied Physics Letters", "Physical Review Applied"]),
 "computer science and AI": ("1702 1707 1703 1708 1709 1712", GENERAL + [
   "Nature Machine Intelligence", "Nature Computational Science", "Science Robotics", "Nature Methods"]),
 "mathematics": ("2604 2607 2608 2602 2610 2612", [] + [
   "Annals of Mathematics", "Inventiones mathematicae", "Journal of the American Mathematical Society",
   "Duke Mathematical Journal", "Acta Mathematica", "Communications on Pure and Applied Mathematics"]),
 "earth and climate": ("1902 1904 1906 1907 1908 1910 1911 2306", GENERAL + [
   "Nature Geoscience", "Nature Climate Change", "Geophysical Research Letters",
   "Earth and Planetary Science Letters", "Journal of Climate"]),
}
# field: arXiv categories. An archive name stands for all of its categories.
CATS = {
 "condensed matter": "cond-mat",
 "quantum and atoms": "quant-ph physics.atom-ph cond-mat.quant-gas",
 "optics and photonics": "physics.optics",
 "materials and applied physics": "cond-mat.mtrl-sci physics.app-ph",
 "astronomy and space": "astro-ph physics.space-ph",
 "particles and nuclei": "hep-ex hep-ph hep-th hep-lat nucl-ex nucl-th",
 "gravity and cosmology": "gr-qc astro-ph.CO",
 "statistical and nonlinear physics": "cond-mat.stat-mech nlin",
 "fluids and plasma": "physics.flu-dyn physics.plasm-ph",
 "biophysics and biology": "physics.bio-ph q-bio",
 "chemistry": "physics.chem-ph",
 "electrical engineering": "eess physics.app-ph cs.ET cs.AR",
 "computer science and AI": "cs.AI cs.LG cs.CL cs.CV cs.RO stat.ML",
 "mathematics": "math math-ph",
 "earth and climate": "physics.ao-ph physics.geo-ph",
}
LIST = {}  # listing pages already read in this run
NAME = {issn: n for n, (issn, _) in J.items()}
SELECT = ("id,doi,title,publication_date,cited_by_count,authorships,primary_location,locations,"
          "primary_topic,is_retracted,abstract_inverted_index")


def ask(**q):
    url = API + urllib.parse.urlencode(q)
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "science-desk/1.0"})
            return json.load(urllib.request.urlopen(req, timeout=40))
        except Exception as e:
            err = e
            time.sleep(2 + 3 * i)
    raise RuntimeError(f"OpenAlex did not answer: {err}")


def clean(s):
    return " ".join(html.unescape(re.sub(r"<[^>]+>", "", s or "")).split())


def paper(w):
    src = (w.get("primary_location") or {}).get("source") or {}
    name = next((NAME[i] for i in src.get("issn") or [] if i in NAME), None)
    ax = next((m.group(1) for l in w.get("locations") or [] for m in
               [re.search(r"arxiv\.org/(?:abs|pdf)/([\w.\-/]+?)(?:v\d+)?$|arxiv\.(\d{4}\.\d{4,5})", l.get("landing_page_url") or "", re.I)]
               if m and m.group(1)), None)
    doi = (w.get("doi") or "").lower()
    if not name and (src.get("id", "").endswith(ARXIV) or "10.48550/arxiv" in doi or src.get("type") != "journal"):
        name = "arXiv"
    ix = w.get("abstract_inverted_index") or {}
    text = " ".join(x for _, x in sorted((i, k) for k, v in ix.items() for i in v))
    au = [a["author"]["display_name"] for a in w.get("authorships") or []]
    return {"title": clean(w.get("title")), "journal": name or src.get("display_name") or "", "date": w["publication_date"],
            "authors": ", ".join(au[:3]) + (" et al." if len(au) > 3 else ""), "n_authors": len(au),
            "url": w.get("doi") or (f"https://arxiv.org/abs/{ax}" if ax else w["id"]),
            "arxiv": f"https://arxiv.org/abs/{ax}" if ax else None, "cited": w["cited_by_count"],
            "topic": (w.get("primary_topic") or {}).get("display_name", ""), "retracted": bool(w.get("is_retracted")), "abstract": clean(text)}


def rank(p, words=()):
    """Journal weight + half a point per doubling of citations. On 3,570 papers
    of December 2025 in four fields, the first 10 by this order went on to get
    31 to 85 citations each on average in 2026, against a median of 4 to 6; they
    held 3 to 6 of each field's 10 most cited. So: good, not complete."""
    s = J.get(p["journal"], ("", 1))[1] + .5 * math.log2(1 + p["cited"])
    hit = [w for w in words if w.lower() in (p["title"] + " " + p["topic"]).lower()]
    return s + 1.5 * min(len(hit), 2), hit


def plain(s):
    return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if not unicodedata.combining(c))


def key(p):
    return re.sub(r"[^a-z0-9]", "", p["title"].lower())[:90]


def tidy(ps):
    """One line per paper (journal and arXiv versions merged), no news items or
    retracted papers."""
    out = {}
    for p in ps:
        news = "10.1038/d4" in p["url"] or not p["n_authors"] or (p["journal"] in ("Nature", "Science") and p["n_authors"] < 2)
        other = "10.5281/" in p["url"] or (p["journal"] == "arXiv" and not p["arxiv"])
        if p["retracted"] or other or news or not p["title"]:
            continue
        o = out.get(key(p))
        if not o or (o["journal"] == "arXiv" and p["journal"] != "arXiv"):
            if o:
                p["arxiv"] = p["arxiv"] or o["arxiv"]
            out[key(p)] = p
        elif p["journal"] == "arXiv":
            o["arxiv"] = o["arxiv"] or p["arxiv"]
    return list(out.values())


def find(field, days=21, words=(), today=None, skip=""):
    subs, names = FIELDS[field]
    subs = "|".join(subs.split())
    today = today or dt.date.today()
    since, year = today - dt.timedelta(days), today - dt.timedelta(365)
    issn = "|".join(J[n][0] for n in names)
    inj = f"primary_topic.subfield.id:{subs},primary_location.source.issn:{issn},to_publication_date:{today},type:article"
    new, page = [], 1
    while page <= 12:  # every paper of the window, 100 at a time
        r = ask(filter=f"{inj},from_publication_date:{since}", sort="cited_by_count:desc", page=page, select=SELECT, **{"per-page": 100})
        new += r["results"]
        if page * 100 >= r["meta"]["count"]:
            break
        page += 1
    top = ask(filter=f"{inj},from_publication_date:{year}", sort="cited_by_count:desc", select=SELECT, **{"per-page": 50})["results"]
    pre = ask(filter=f"primary_topic.subfield.id:{subs},locations.source.id:{ARXIV},from_publication_date:{year},to_publication_date:{today}",
              sort="cited_by_count:desc", select=SELECT, **{"per-page": 50})["results"]
    allnew = [paper(w) for w in new]
    seen = {n: [0, ""] for n in names}
    for p in allnew:
        if p["journal"] in seen:
            seen[p["journal"]][0] += 1
            seen[p["journal"]][1] = max(seen[p["journal"]][1], p["date"])
    N, T = tidy(allnew), tidy([paper(w) for w in top + pre])
    if skip:
        N, T = ([p for p in l if p["url"] not in skip and not (p["arxiv"] and p["arxiv"] in skip)] for l in (N, T))
    for p in N + T:
        p["score"], hit = rank(p, words)
        why = [f"in {p['journal']}" if p["journal"] != "arXiv" else "arXiv preprint, not refereed"]
        if p["cited"]:
            why.append(f"cited {p['cited']} times" + (" so far, counting its preprint" if p in N and p["arxiv"] else " so far"))
        if hit:
            why.append("matches: " + ", ".join(hit))
        p["why"] = "; ".join(why)
    N.sort(key=lambda p: (-p["score"], p["date"]))
    T.sort(key=lambda p: (not rank(p, words)[1], -p["cited"]))
    return {"field": field, "date": str(today), "since": str(since), "source": "OpenAlex",
            "new": N, "year": T, "journals": seen, "partial": page > 12,
            "nothing": [n for n in names if not seen[n][0]]}


def listing(archive):
    """Today's page of an arXiv archive: (its date, new and cross-listed papers)."""
    if archive in LIST:
        return LIST[archive]
    if LIST:
        time.sleep(15)  # arXiv asks robots to wait this long between pages
    req = urllib.request.Request(f"https://arxiv.org/list/{archive}/new", headers={"User-Agent": "science-desk/1.0"})
    page = urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "replace")
    m = re.search(r"Showing new listings for \w+, (\d+ \w+ \d{4})", page)
    if not m:
        raise RuntimeError("the page has no date")
    day = dt.datetime.strptime(m.group(1), "%d %B %Y").date().isoformat()
    out = []
    for it in re.split(r"<h3>Replacement submissions", page)[0].split("<dt>")[1:]:
        aid = re.search(r'href ?="/abs/([^"]+)"', it)
        title = re.search(r"list-title[^>]*>.*?</span>(.*?)</div>", it, re.S)
        if not aid or not title:
            continue
        au = re.findall(r"searchtype=author[^>]*>([^<]+)</a>", it)
        subj = re.search(r"list-subjects[^>]*>(.*?)</div>", it, re.S)
        ab = re.search(r"<p class='mathjax'>(.*?)</p>", it, re.S)
        cats = re.findall(r"\(([a-z\-]+(?:\.[A-Za-z\-]+)?)\)", clean(subj.group(1)) if subj else "")
        url = "https://arxiv.org/abs/" + aid.group(1)
        out.append({"title": clean(title.group(1)), "journal": "arXiv", "date": day, "authors": ", ".join(map(clean, au[:3])) + (" et al." if len(au) > 3 else ""),
                    "url": url, "arxiv": url, "topic": cats[0] if cats else archive, "cats": cats, "abstract": clean(ab.group(1)) if ab else ""})
    LIST[archive] = day, out
    return LIST[archive]


def today(field, words=(), seen=None, day=None):
    """The newest arXiv listing and the journals' last ten days, without what was listed before. `seen` maps link -> the day
    it was first listed, and is updated. Without it: the last two days."""
    day = day or dt.date.today()
    seen = {} if seen is None else seen
    first = "#" + field not in seen  # this field was never looked at
    seen["#" + field] = str(day)
    want, got, src = CATS[field].split(), [], []
    inside = lambda c: any(c == w or c.startswith(w + ".") for w in want)
    for arc in dict.fromkeys(w.split(".")[0] for w in want):
        try:
            d, ps = listing(arc)
            ps = [p for p in ps if any(map(inside, p["cats"]))]
            new = [p for p in ps if seen.get(p["url"], str(day)) == str(day)]
            src.append({"name": f"arXiv {arc}", "newest": d, "new": len(new), **({"note": "same list as last time"} if ps and not new else {})})
            got += [dict(p, main=inside(p["cats"][0])) for p in new]
        except Exception as e:
            src.append({"name": f"arXiv {arc}", "new": 0, "failed": str(e)[:120]})
    subs, names = FIELDS[field]
    flt = (f"primary_topic.subfield.id:{'|'.join(subs.split())},primary_location.source.issn:{'|'.join(J[n][0] for n in names)},"
           f"from_publication_date:{day - dt.timedelta(10)},to_publication_date:{day},type:article")
    try:
        ws, page = [], 1
        while page <= 12:
            r = ask(filter=flt, sort="publication_date:desc", page=page, select=SELECT, **{"per-page": 100})
            ws += r["results"]
            if page * 100 >= r["meta"]["count"]:
                break
            page += 1
        ps = tidy([paper(w) for w in ws])
        if first:  # nothing remembered yet: only yesterday and today count as new
            for p in ps:
                if p["date"] < str(day - dt.timedelta(1)):
                    seen[p["url"]] = p["date"]
        js = [p for p in ps if seen.get(p["url"], str(day)) == str(day)]
        for p in js:
            m = re.search(r"/(\d\d)(\d\d)\.\d", p["arxiv"] or "")
            if m:  # when the preprint came out: a paper can be new in a journal and a year old
                p["preprint"] = f"20{m.group(1)}-{m.group(2)}"
            p["main"] = True
        got += js
        for n in names:
            mine = [p["date"] for p in js if p["journal"] == n]
            src.append({"name": n, "newest": max(mine), "new": len(mine)} if mine else {"name": n, "new": 0})
    except Exception as e:
        src.append({"name": "all journals", "new": 0, "failed": str(e)[:120]})
    out = {}
    for p in got:
        o = out.get(key(p))
        if o:  # the same paper on arXiv and in a journal
            j, a = (p, o) if o["journal"] == "arXiv" else (o, p)
            j["arxiv"] = j["arxiv"] or a["arxiv"]
            p = j
        out[key(p)] = p
    for p in out.values():
        t, ab = plain(p["title"]), plain(p["abstract"])
        hit = [w for w in words if plain(w) in t or plain(w) in ab]
        p["score"] = sum(2 if plain(w) in t else 1 for w in hit) + J.get(p["journal"], ("", .5))[1] + .5 * p.pop("main")
        old = p.get("preprint") and int(p["date"][:4]) * 12 + int(p["date"][5:7]) - int(p["preprint"][:4]) * 12 - int(p["preprint"][5:]) > 3
        p["why"] = "; ".join(filter(None, [("on arXiv " if p["journal"] == "arXiv" else f"in {p['journal']} ") + p["date"],
                                           old and f"preprint already out {p['preprint']}", hit and "matches: " + ", ".join(hit)]))
        if old:
            p["score"] -= 1.5
        seen.setdefault(p["url"], str(day))
    return {"field": field, "date": str(day), "today": sorted(out.values(), key=lambda p: -p["score"]), "sources": src}


def main(a):
    if "--fields" in a or not a:
        print(__doc__, "\nFields:", "; ".join(FIELDS))
        return
    if a[0] not in ("today", "best") or len(a) < 2 or a[1] not in FIELDS:
        sys.exit("First word: today or best. Then a field: " + "; ".join(FIELDS))
    opt = lambda k, d: a[a.index(k) + 1] if k in a else d
    words = [w.strip() for w in opt("--words", "").split(",") if w.strip()]

    def show(ps, n):
        for p in ps[:int(opt("--n", n))]:
            print(f"- {p['title']}\n    {p['authors']} | {p['date']} | {p['why']}\n    {p['url']}" + (f" | {p['arxiv']}" if p["arxiv"] and p["arxiv"] != p["url"] else ""))
    if a[0] == "today":
        f, seen = opt("--seen", ""), {}
        if f and glob.glob(f):
            seen = json.load(open(f, encoding="utf-8"))
        r = today(a[1], words, seen)
        print(f"TODAY, {r['date']}: {len(r['today'])} new papers")
        show(r["today"], 30)
        print("\nSources:", "; ".join(f"{x['name']} {'FAILED: ' + x['failed'] if x.get('failed') else str(x['new']) + (' (' + x['newest'] + ')' if x.get('newest') else '')}" for x in r["sources"]))
        if f:
            keep = str(dt.date.today() - dt.timedelta(40))
            json.dump({k: v for k, v in seen.items() if v > keep}, open(f, "w", encoding="utf-8"), indent=0)
    else:
        old = "".join(open(f, encoding="utf-8").read() for f in glob.glob(opt("--skip", "") + "/*.json")) if "--skip" in a else ""
        r = find(a[1], int(opt("--days", 21)), words, skip=old)
        for t, k in ((f"NEW since {r['since']}, by journal and citations", "new"), ("MOST CITED, last 12 months", "year")):
            print(f"\n{t}")
            show(r[k], 12)
        print(f"\nChecked {len(r['journals'])} journals:", ", ".join(f"{k} {v[0]}" for k, v in r["journals"].items() if v[0]))
        print("Nothing found for:", ", ".join(r["nothing"]) or "none", "(no new paper in this field, or the index is behind)")
    if "--json" in a:
        json.dump(r, open(opt("--json", ""), "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main(sys.argv[1:])
