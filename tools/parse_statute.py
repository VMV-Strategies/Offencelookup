import re, json, sys

SECTION_RE = re.compile(r'^(\d{1,4}[A-Z]?(?:\.\d+)?)\s')
SUBSECTION_LEAD_RE = re.compile(r'^\(\d+(?:\.\d+)?\)\s*')
PART_RE = re.compile(r'^(PART\s|DIVISION\s|SCHEDULE\b)')  # case-sensitive: real headings are ALL CAPS;

def looks_like_real_section_start(s, m):
    """Guard against false positives where a cross-reference list wraps onto a
    new line starting with a bare number, e.g. '...section 343, 346 or\n348 in
    relation to...'. Genuine section-start text (after an optional (n)
    subsection marker) always begins with a capital letter, '[', or is empty."""
    rest = s[m.end():].lstrip()
    m2 = SUBSECTION_LEAD_RE.match(rest)
    if m2:
        rest = rest[m2.end():]
    if not rest:
        return True
    return rest[0].isupper() or rest[0] in '[('

def dedup_heading(h):
    """Collapse an exact repeated heading like 'Mischief Mischief' or
    'Right to Counsel Right to counsel' down to a single occurrence."""
    words = h.split()
    n = len(words)
    if n >= 2 and n % 2 == 0:
        half = n // 2
        first = ' '.join(words[:half]).lower()
        second = ' '.join(words[half:]).lower()
        if first == second:
            return ' '.join(words[:half])
    return h
NOISE_EXACT = set()  # filled per-file with known running header/title lines
NOISE_PATTERNS = [
    re.compile(r'^Current to\b'),
    re.compile(r'^Last amended on\b'),
    re.compile(r'^Sections?\s+\d'),
    re.compile(r'^Article[s]?\s+\d'),
    re.compile(r'^\d+\s*$'),                 # bare page numbers
    re.compile(r'^TABLE OF PROVISIONS$', re.IGNORECASE),
    re.compile(r'^SHORT TITLE$', re.IGNORECASE),
]

FRENCH_CHAR_RE = re.compile(r'[àâäéèêëîïôöùûüçÀÂÄÉÈÊËÎÏÔÖÙÛÜÇ]')
FRENCH_APOSTROPHE_RE = re.compile(r"\b(?:qu|[dljsnmct])['’]\w", re.IGNORECASE)
FRENCH_STOPWORDS = set("de du des le la les un une et est dans que qui pour par sur au aux ce ces son sa ses "
                        "il elle ne pas plus tout tous toute toutes avec sans etre avoir fait faire dont ou "
                        "vous nous entre selon ainsi aucune aucun quiconque".split())

def looks_french(tok):
    t = tok.strip()
    if not t:
        return False
    if FRENCH_CHAR_RE.search(t) or FRENCH_APOSTROPHE_RE.search(t):
        return True
    # keep hyphens attached to words: an English line-wrap fragment like "de-"
    # (from "de-\nscribed") must NOT collapse to the French stopword "de".
    words = re.findall(r"[a-zA-Z'-]+", t.lower())
    return any(w in FRENCH_STOPWORDS for w in words)

def english_column(raw_line):
    """Strip the French column from a bilingual side-by-side line.
    Column widths vary line-to-line (pdftotext -layout is not fixed-width), so a
    whitespace-run threshold alone can't separate 'small internal gap' (e.g. list
    indents up to ~16 spaces) from 'real column gap' (which can be as narrow as
    ~7 spaces on a long line) -- the two ranges overlap. Instead, split on runs of
    >=3 spaces into candidate tokens and walk left to right, stopping at the first
    token that looks French (accented character, French elision like qu'/l'/d', or
    a French stopword). Everything before that point is the English column."""
    line = raw_line.rstrip('\n')
    if not line.strip():
        return ''
    leading_indent = len(line) - len(line.lstrip(' '))
    tokens = re.split(r' {3,}', line)
    kept = []
    for tok in tokens:
        if tok.strip() == '':
            continue
        if looks_french(tok):
            break
        kept.append(tok.strip())
    if not kept:
        return ''
    indent = min(leading_indent, 8)
    return (' ' * indent) + ' '.join(kept)

BOUNDARY_RE = re.compile(r'^(SCHEDULE\b|RELATED PROVISIONS\b|AMENDMENTS NOT IN FORCE\b|FORM\s+\d)')

def is_noise(line, title_line):
    s = line.strip()
    if not s:
        return False  # blank lines handled separately
    if title_line and s == title_line:
        return True
    for pat in NOISE_PATTERNS:
        if pat.match(s):
            return True
    return False

def parse(raw_path, title_line, out_path, statute_code):
    with open(raw_path, encoding='utf-8', errors='replace') as f:
        raw_lines = f.readlines()

    cleaned = []
    for rl in raw_lines:
        eng = english_column(rl)
        if eng.strip() == '':
            cleaned.append('')  # blank marker
            continue
        if not eng.startswith(' ') and BOUNDARY_RE.match(eng.strip()):
            break  # stop before schedules/related-provisions/forms appendix material (real
                   # top-level headings sit at column 0; TOC references to them are indented)
        if is_noise(eng, title_line):
            continue
        cleaned.append(eng)

    sections = {}
    order = []
    current_num = None
    current_heading = ''
    current_part = ''
    current_body = []
    pending_heading = []

    def flush():
        nonlocal current_body
        if current_num is None:
            return
        trim = len(pending_heading)
        body_lines = current_body[:-trim] if trim and len(current_body) >= trim else current_body
        text = '\n'.join(l for l in body_lines).strip('\n ')
        text = re.sub(r'\n{2,}', '\n\n', text)
        text = re.sub(r'[ \t]+', ' ', text)
        sections[current_num] = {
            'section': current_num,
            'heading': dedup_heading(current_heading.strip()),
            'part': current_part.strip(),
            'text': text.strip(),
        }
        if current_num not in order:
            order.append(current_num)

    for line in cleaned:
        if line == '':
            pending_heading = []
            if current_num is not None:
                current_body.append('')
            continue
        s = line.strip()
        if PART_RE.match(s):
            current_part = s
            pending_heading = []
            continue
        m = SECTION_RE.match(s)
        if m and not looks_like_real_section_start(s, m):
            m = None  # false positive: mid-sentence cross-reference wrap, not a real section start
        if m:
            new_num = m.group(1)
            flush()
            current_heading = ' '.join(pending_heading).strip()
            current_num = new_num
            current_body = [line]
            pending_heading = []
        else:
            if current_num is None:
                pending_heading.append(line.strip())
                pending_heading = pending_heading[-3:]
                continue
            current_body.append(line)
            pending_heading.append(line.strip())
            pending_heading = pending_heading[-3:]
    flush()

    result = [sections[n] for n in order if sections[n]['text']]
    # drop entries that are clearly leftover TOC crumbs with near-empty body
    result = [r for r in result if len(r['text']) > 3]
    with open(out_path, 'w', encoding='utf-8') as out:
        json.dump({'statute': statute_code, 'sections': result}, out, ensure_ascii=False, indent=0)
    print(f'{statute_code}: {len(result)} sections -> {out_path}')

if __name__ == '__main__':
    parse('raw/ccc.txt', 'Criminal Code', 'ccc.json', 'Criminal Code (R.S.C. 1985, c. C-46)')
    parse('raw/cdsa.txt', 'Controlled Drugs and Substances Act', 'cdsa.json', 'Controlled Drugs and Substances Act (S.C. 1996, c. 19)')
    parse('raw/ycja.txt', 'Youth Criminal Justice Act', 'ycja.json', 'Youth Criminal Justice Act (S.C. 2002, c. 1)')
    parse('raw/privacy.txt', 'Privacy Act', 'privacy.json', 'Privacy Act (R.S.C. 1985, c. P-21)')
