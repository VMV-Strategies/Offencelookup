(function(){
  "use strict";

  var STATUTE_META = {
    ccc: { label: "Criminal Code", file: "data/ccc.json" },
    cdsa: { label: "CDSA", file: "data/cdsa.json" },
    ycja: { label: "YCJA", file: "data/ycja.json" },
    privacy: { label: "Privacy Act", file: "data/privacy.json" }
  };

  var statuteData = {};      // statuteKey -> { section -> {section,heading,part,text} }
  var offencesData = null;   // parsed offences.json
  var dataReady = false;

  var els = {};

  function $(id){ return document.getElementById(id); }

  function escapeAttr(s){ return (s||"").replace(/"/g, "&quot;"); }

  function norm(s){
    return (s||"").toLowerCase().replace(/[’']/g, "'");
  }

  // ---------- Data loading ----------

  function loadAll(){
    var jobs = [];
    Object.keys(STATUTE_META).forEach(function(key){
      jobs.push(
        fetch(STATUTE_META[key].file).then(function(r){ return r.json(); }).then(function(json){
          var map = {};
          (json.sections || []).forEach(function(s){ map[s.section] = s; });
          statuteData[key] = { map: map, statuteName: json.statute };
        }).catch(function(err){
          console.warn("Could not load", STATUTE_META[key].file, err);
          statuteData[key] = { map: {}, statuteName: STATUTE_META[key].label };
        })
      );
    });
    jobs.push(
      fetch("data/offences.json").then(function(r){ return r.json(); }).then(function(json){
        offencesData = json;
      })
    );
    return Promise.all(jobs).then(function(){ dataReady = true; buildSectionIndex(); });
  }

  // ---------- Matching ----------

  // Requires an explicit "s." / "section" / "§" prefix so ordinary numbers in a prompt
  // (an age, a quantity, a street address) are never mistaken for a section reference.
  var SECTION_REF_RE = /\b(?:s\.?|sec\.?|section|§)\s?(\d{1,4}(?:\.\d+)?)\b/i;

  var YOUTH_RE = /\b(youth|young person|young offender|juvenile|minor|teen|teenager|underage)\b|\b(1[0-7])[\s-]?year|\bage(?:d)?\s?(1[0-7])\b/i;

  function findExplicitSection(promptNorm){
    var m = SECTION_REF_RE.exec(promptNorm);
    if (!m) return null;
    var num = m[1];
    var hits = [];
    Object.keys(statuteData).forEach(function(key){
      if (key === "privacy") return; // rarely what an officer means by a bare number
      var entry = statuteData[key].map[num];
      if (entry) hits.push({ statute: key, section: num, entry: entry });
    });
    return hits.length ? hits : null;
  }

  var STOPWORDS = {"a":1,"an":1,"the":1,"of":1,"in":1,"on":1,"with":1,"and":1,"or":1,"to":1,"for":1,"is":1,"are":1,
    "was":1,"were":1,"be":1,"his":1,"her":1,"their":1,"it":1,"its":1,"that":1,"this":1,"at":1,"by":1,"he":1,"she":1,
    "they":1,"them":1,"who":1,"one":1,"had":1,"has":1,"have":1};

  // Extra boilerplate stopwords used only for full-text statute search (task 8) -- common legal
  // filler words that appear in nearly every section and would otherwise cause false matches.
  var LEGAL_STOPWORDS = {"offence":1,"offences":1,"act":1,"acts":1,"subsection":1,"subsections":1,"paragraph":1,
    "paragraphs":1,"section":1,"sections":1,"court":1,"justice":1,"peace":1,"shall":1,"may":1,"every":1,"person":1,
    "persons":1,"commit":1,"commits":1,"committing":1,"guilty":1,"indictable":1,"summary":1,"conviction":1,"convictions":1,
    "liable":1,"provide":1,"provided":1,"provides":1,"mean":1,"means":1,"under":1,"upon":1,"where":1,"other":1,"any":1,
    "such":1,"being":1,"been":1,"having":1,"made":1,"make":1,"makes":1,"given":1,"give":1,"order":1,"orders":1,"term":1,
    "terms":1,"not":1,"if":1,"purpose":1,"purposes":1,"referred":1,"respect":1,"proceeding":1,"proceedings":1,"apply":1,
    "applies":1,"application":1,"whether":1,"before":1,"after":1,"than":1,"also":1,"same":1,"only":1,"more":1,"which":1};

  // naive stemmer: strips a trailing 's' so "baggies"~"baggie", "scales"~"scale" line up
  function stem(w){ return (w.length > 3 && w.charAt(w.length - 1) === "s") ? w.slice(0, -1) : w; }

  function wordsOf(phrase){
    return norm(phrase).split(/[^a-z0-9']+/).filter(function(w){ return w && !STOPWORDS[w]; }).map(stem);
  }

  // stricter tokenizer used only for full-text statute search -- drops legal boilerplate too
  function wordsOfForStatuteSearch(phrase){
    return wordsOf(phrase).filter(function(w){ return !LEGAL_STOPWORDS[w] && w.length > 2; });
  }

  // ---------- Full-text search across every section of every uploaded statute ----------
  // (Task: "actively compare against the uploaded PDFs" -- goes beyond the curated 19
  // offences below and surfaces any section whose real wording overlaps the prompt.)

  var sectionIndex = null;

  function buildSectionIndex(){
    sectionIndex = [];
    ["ccc", "cdsa", "ycja"].forEach(function(key){
      var bucket = statuteData[key];
      if (!bucket) return;
      Object.keys(bucket.map).forEach(function(num){
        var rec = bucket.map[num];
        var words = wordsOfForStatuteSearch((rec.heading || "") + " " + (rec.text || ""));
        if (!words.length) return;
        var wset = {};
        words.forEach(function(w){ wset[w] = true; });
        sectionIndex.push({ statute: key, section: num, heading: rec.heading, part: rec.part, wset: wset, wcount: words.length });
      });
    });
  }

  function searchStatuteSections(promptRaw, excludeSet, limit){
    if (!sectionIndex) buildSectionIndex();
    var promptWords = wordsOfForStatuteSearch(promptRaw);
    if (!promptWords.length) return [];
    var uniquePromptWords = {};
    promptWords.forEach(function(w){ uniquePromptWords[w] = true; });

    var results = [];
    sectionIndex.forEach(function(s){
      var key = s.statute + ":" + s.section;
      if (excludeSet[key]) return;
      var matched = 0;
      Object.keys(uniquePromptWords).forEach(function(w){ if (s.wset[w]) matched++; });
      if (matched < 3) return; // require a real cluster of overlapping distinctive words, not one coincidence
      var score = matched / Math.sqrt(s.wcount);
      results.push({ statute: s.statute, section: s.section, heading: s.heading, part: s.part, matched: matched, score: score });
    });
    results.sort(function(a, b){ return b.score - a.score; });
    return results.slice(0, limit || 5);
  }

  function scoreOffence(promptRaw, promptWordSet, offence){
    var score = 0;
    var promptNorm = norm(promptRaw);
    (offence.keywords || []).forEach(function(kw){
      var k = norm(kw);
      if (promptNorm.indexOf(k) !== -1){
        score += 2 + (k.split(" ").length - 1) * 0.5; // exact phrase = strongest signal
        return;
      }
      var kwWords = wordsOf(kw);
      if (!kwWords.length) return;
      var matched = kwWords.filter(function(w){ return promptWordSet[w]; }).length;
      var frac = matched / kwWords.length;
      if (kwWords.length === 1){
        if (frac === 1) score += 1;
      } else if (frac >= 0.7){
        score += frac; // partial/reordered phrase match (handles plurals, insertions, rewording)
      }
    });
    return score;
  }

  function runSearch(promptRaw){
    var promptNorm = norm(promptRaw);
    var promptWordSet = {};
    wordsOf(promptRaw).forEach(function(w){ promptWordSet[w] = true; });
    var scored = (offencesData.offences || []).map(function(o){
      return { offence: o, score: scoreOffence(promptRaw, promptWordSet, o) };
    }).filter(function(x){ return x.score > 0; });

    scored.sort(function(a, b){ return b.score - a.score; });
    var top = scored.slice(0, 6).map(function(x){ return x.offence; });

    var explicitSections = findExplicitSection(promptNorm);
    var isYouth = YOUTH_RE.test(promptRaw);

    var excludeSet = {};
    (explicitSections || []).forEach(function(h){ excludeSet[h.statute + ":" + h.section] = true; });
    top.forEach(function(o){ excludeSet[o.statute + ":" + o.section] = true; });
    var otherSections = searchStatuteSections(promptRaw, excludeSet, 5);

    return { matches: top, explicitSections: explicitSections, isYouth: isYouth, otherSections: otherSections };
  }

  // ---------- Rendering ----------

  function classificationBadgeClass(classification){
    var c = (classification || "").toLowerCase();
    if (c.indexOf("indictable") === 0 || (c.indexOf("indictable") !== -1 && c.indexOf("hybrid") === -1)) return "indictable";
    if (c.indexOf("hybrid") !== -1) return "hybrid";
    if (c.indexOf("summary") !== -1) return "summary";
    return "";
  }

  function statuteLabel(key){ return (STATUTE_META[key] || {}).label || key; }

  function buildStatuteTextBlock(statuteKey, sectionNum, idSuffix){
    var rec = statuteData[statuteKey] && statuteData[statuteKey].map[sectionNum];
    var uid = "stx_" + idSuffix;
    var label = statuteLabel(statuteKey) + " s." + sectionNum + (rec && rec.heading ? " — " + rec.heading : "");
    // Shown open by default -- exact statute wording is core to this app, not an optional extra tap.
    var html = '<div class="statute-toggle" data-target="' + uid + '" data-open-label="Hide exact statute text (' + label.replace(/"/g,"&quot;").replace(/</g,"&lt;") + ')" data-closed-label="Show exact statute text (' + label.replace(/"/g,"&quot;").replace(/</g,"&lt;") + ')">' +
                 '<span>Hide exact statute text (' + label.replace(/</g,"&lt;") + ')</span>' +
               '</div>' +
               '<div class="statute-text open" id="' + uid + '"></div>';
    return { html: html, uid: uid, text: rec ? rec.text : "(Section text not found in the uploaded PDF — check the number or verify against the official Act.)", part: rec ? rec.part : "" };
  }

  function renderList(items){
    if (!items || !items.length) return "";
    return "<ul class='section-list'>" + items.map(function(i){
      return "<li>" + i.replace(/</g,"&lt;") + "</li>";
    }).join("") + "</ul>";
  }

  var statuteBlocksToFill = [];

  // ---------- Visual aids ----------

  function renderChecklist(items, seizureStyle){
    if (!items || !items.length) return "";
    return '<div class="checklist">' + items.map(function(item, idx){
      return '<div class="checklist-item' + (seizureStyle ? " seizure" : "") + '">' +
               '<span class="checklist-badge">' + (idx + 1) + '</span>' +
               '<span class="checklist-text">' + item.replace(/</g,"&lt;") + '</span>' +
             '</div>';
    }).join("") + "</div>";
  }

  var SEIZURE_STEPS = [
    "Seize it — reasonable grounds to believe it's evidence, or was obtained by/used in the offence",
    "Log and photograph it — keep the chain of custody intact from scene to exhibit locker",
    "Report it or bring it before a justice (CC s.490)",
    "Return it to the rightful owner, or apply to keep/forfeit it, once it's no longer needed as evidence"
  ];

  function renderSeizureChecklist(){
    return renderChecklist(SEIZURE_STEPS, true);
  }

  function renderArrestFlow(classification){
    var c = (classification || "").toLowerCase();
    var hasIndictable = c.indexOf("indictable") !== -1;
    var hasHybridSummary = c.indexOf("hybrid") !== -1 || c.indexOf("summary") !== -1;
    // Some offences (e.g. B&E) are indictable in one situation and hybrid in another --
    // in that mixed case, highlight both branches rather than picking (and implying) just one.
    var mixed = hasIndictable && hasHybridSummary;
    var leftCls = "green" + ((hasIndictable || mixed) ? " active" : (hasHybridSummary ? " muted" : ""));
    var rightCls = "amber" + ((hasHybridSummary || mixed) ? " active" : (hasIndictable ? " muted" : ""));
    return (
      '<div class="flow">' +
        '<div class="flow-box neutral"><span class="flow-icon">⚖️</span><span>What type of offence is this?</span></div>' +
        '<div class="flow-arrow">↓</div>' +
        '<div class="flow-branch-row">' +
          '<div class="flow-box ' + leftCls + '"><span class="flow-icon">🚔</span><span><strong>Indictable</strong><br>Arrest without warrant OK — s.495(1)(a)</span></div>' +
          '<div class="flow-box ' + rightCls + '"><span class="flow-icon">🔎</span><span><strong>Hybrid / summary</strong><br>Check public-interest factors — s.495(2)</span></div>' +
        '</div>' +
        '<div class="flow-chips">' +
          '<span class="chip-mini">Identity unknown</span><span class="chip-mini">Evidence at risk</span>' +
          '<span class="chip-mini">May continue offence</span><span class="chip-mini">May skip court</span>' +
        '</div>' +
        '<div class="flow-caption">Any one true → arrest is usually justified. None true → issue an appearance notice instead (s.496).</div>' +
      '</div>'
    );
  }

  function renderSearchFlow(statuteKey){
    var isCdsa = statuteKey === "cdsa";
    var warrantSection = isCdsa ? "CDSA s.11" : "CC s.487";
    var exigentSection = isCdsa ? "CDSA s.11(7)" : "CC s.487.11";
    return (
      '<div class="flow">' +
        '<div class="flow-box neutral"><span class="flow-icon">📄</span><span>Do you have a warrant (' + warrantSection + ')?</span></div>' +
        '<div class="flow-arrow">↓</div>' +
        '<div class="flow-branch-row">' +
          '<div class="flow-box green"><span class="flow-icon">✅</span><span><strong>Yes</strong><br>Search is authorized</span></div>' +
          '<div class="flow-box amber"><span class="flow-icon">❓</span><span><strong>No</strong><br>Check the exceptions below</span></div>' +
        '</div>' +
        '<div class="flow-chips">' +
          '<span class="chip-mini">Incident to arrest</span><span class="chip-mini">Plain view</span>' +
          '<span class="chip-mini">Consent</span><span class="chip-mini">Exigent (' + exigentSection + ')</span>' +
        '</div>' +
        '<div class="flow-caption">Any exception applies → a warrantless search may be lawful. None apply → get a warrant (' + warrantSection + ') first.</div>' +
      '</div>'
    );
  }

  function renderSimpleBlock(uid, rows){
    // rows: [{label, text}]
    var body = rows.filter(function(r){ return r.text; }).map(function(r){
      return '<div class="simple-row"><strong>' + r.label.replace(/</g,"&lt;") + '</strong>' + r.text.replace(/</g,"&lt;") + '</div>';
    }).join("");
    if (!body) return "";
    return (
      '<div class="simple-toggle" data-target="' + uid + '"><span>🧒 Explain this simply</span></div>' +
      '<div class="simple-block" id="' + uid + '">' + body + '</div>'
    );
  }

  function offenceCardHtml(offence, idx, autoOpen){
    var badgeClass = classificationBadgeClass(offence.classification);
    var stBlock = buildStatuteTextBlock(offence.statute, offence.section, "off_" + idx);
    statuteBlocksToFill.push(stBlock);

    return (
      '<div class="card' + (autoOpen ? " open" : "") + '" data-card>' +
        '<div class="card-head" data-toggle>' +
          '<div class="card-title-wrap">' +
            '<p class="card-title">' + offence.name.replace(/</g,"&lt;") + '</p>' +
            '<div class="card-sub">' +
              '<span class="badge ' + badgeClass + '">' + (offence.classification || "").replace(/</g,"&lt;") + '</span>' +
              '<span>' + statuteLabel(offence.statute) + ' s.' + offence.section + '</span>' +
            '</div>' +
          '</div>' +
          '<svg class="chevron" viewBox="0 0 24 24" fill="none"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</div>' +
        '<div class="card-body">' +
          '<div class="section-block">' +
            '<div class="section-label">Facts in issue / elements</div>' +
            renderChecklist(offence.elements, false) +
          '</div>' +
          '<div class="section-block">' +
            '<div class="section-label arrest">Arrest authority</div>' +
            '<p class="section-text">' + (offence.arrest_authority || "").replace(/</g,"&lt;") + '</p>' +
            renderArrestFlow(offence.classification) +
          '</div>' +
          '<div class="section-block">' +
            '<div class="section-label search">Search authority</div>' +
            '<p class="section-text">' + (offence.search_authority || "").replace(/</g,"&lt;") + '</p>' +
            renderSearchFlow(offence.statute) +
          '</div>' +
          '<div class="section-block">' +
            '<div class="section-label seizure">Seizure authority</div>' +
            '<p class="section-text">' + (offence.seizure_authority || "").replace(/</g,"&lt;") + '</p>' +
            renderSeizureChecklist() +
          '</div>' +
          renderSimpleBlock("simple_" + idx, [
            { label: "What it means: ", text: offence.simple_elements },
            { label: "Arrest: ", text: offence.simple_arrest },
            { label: "Search: ", text: offence.simple_search },
            { label: "Seizure: ", text: offence.simple_seizure }
          ]) +
          stBlock.html +
        '</div>' +
      '</div>'
    );
  }

  function sectionLookupCardHtml(hit, idx){
    var stBlock = buildStatuteTextBlock(hit.statute, hit.section, "lookup_" + idx);
    statuteBlocksToFill.push(stBlock);
    var heading = hit.entry.heading ? " — " + hit.entry.heading : "";
    return (
      '<div class="card open" data-card>' +
        '<div class="card-head" data-toggle>' +
          '<div class="card-title-wrap">' +
            '<p class="card-title">' + statuteLabel(hit.statute) + ' s.' + hit.section + heading.replace(/</g,"&lt;") + '</p>' +
            '<div class="card-sub"><span>Direct section lookup' + (hit.entry.part ? " · " + hit.entry.part.replace(/</g,"&lt;") : "") + '</span></div>' +
          '</div>' +
          '<svg class="chevron" viewBox="0 0 24 24" fill="none"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</div>' +
        '<div class="card-body">' +
          stBlock.html +
        '</div>' +
      '</div>'
    );
  }

  function otherSectionCardHtml(hit, idx, autoOpen){
    var stBlock = buildStatuteTextBlock(hit.statute, hit.section, "other_" + idx);
    statuteBlocksToFill.push(stBlock);
    var heading = hit.heading ? " — " + hit.heading : "";
    return (
      '<div class="card' + (autoOpen ? " open" : "") + '" data-card>' +
        '<div class="card-head" data-toggle>' +
          '<div class="card-title-wrap">' +
            '<p class="card-title">' + statuteLabel(hit.statute) + ' s.' + hit.section + heading.replace(/</g,"&lt;") + '</p>' +
            '<div class="card-sub"><span>Matched wording in your uploaded PDF' + (hit.part ? " · " + hit.part.replace(/</g,"&lt;") : "") + '</span></div>' +
          '</div>' +
          '<svg class="chevron" viewBox="0 0 24 24" fill="none"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</div>' +
        '<div class="card-body">' +
          stBlock.html +
        '</div>' +
      '</div>'
    );
  }

  function generalCardHtml(key, gen, idOpen){
    var visual = "";
    if (key === "arrest") visual = renderArrestFlow(null);
    else if (key === "search") visual = renderSearchFlow("ccc");
    else if (key === "seizure") visual = renderSeizureChecklist();
    return (
      '<div class="card' + (idOpen ? " open" : "") + '" data-card>' +
        '<div class="card-head" data-toggle>' +
          '<div class="card-title-wrap"><p class="card-title">' + gen.title.replace(/</g,"&lt;") + '</p></div>' +
          '<svg class="chevron" viewBox="0 0 24 24" fill="none"><path d="M9 6l6 6-6 6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' +
        '</div>' +
        '<div class="card-body">' +
          renderList(gen.points) +
          visual +
          renderSimpleBlock("simple_gen_" + key, [{ label: "In plain words: ", text: gen.simple }]) +
        '</div>' +
      '</div>'
    );
  }

  function render(promptRaw, result){
    els.emptyState.hidden = true;
    els.resultsSection.hidden = false;
    statuteBlocksToFill = [];

    var metaBits = [];
    if (result.matches.length) metaBits.push(result.matches.length + " possible offence" + (result.matches.length === 1 ? "" : "s"));
    if (result.explicitSections) metaBits.push(result.explicitSections.length + " direct section match" + (result.explicitSections.length === 1 ? "" : "es"));
    if (result.otherSections && result.otherSections.length) metaBits.push(result.otherSections.length + " other section" + (result.otherSections.length === 1 ? "" : "s") + " matched by wording");
    els.resultsMeta.textContent = metaBits.length ? metaBits.join(" · ") : "No direct keyword match — showing general authority below";

    var cardsHtml = "";
    (result.explicitSections || []).forEach(function(hit, i){ cardsHtml += sectionLookupCardHtml(hit, "s" + i); });
    result.matches.forEach(function(offence, i){ cardsHtml += offenceCardHtml(offence, i, i === 0 && (!result.explicitSections || !result.explicitSections.length)); });

    if (!cardsHtml){
      var fallbackMsg = result.otherSections && result.otherSections.length
        ? "No curated offence matched, but wording matches were found directly in your uploaded PDFs — see \"Other sections\" below."
        : "No offence keywords matched and no section number was recognized. Try adding more detail (what was taken/damaged/threatened, weapon, injuries), or type a section number like <strong>s. 348</strong>.";
      cardsHtml = '<div class="card" data-card><div class="card-body" style="display:block;padding:18px;"><p class="section-text">' + fallbackMsg + '</p></div></div>';
    }
    els.offenceCards.innerHTML = cardsHtml;

    var otherHtml = "";
    (result.otherSections || []).forEach(function(hit, i){ otherHtml += otherSectionCardHtml(hit, i, i === 0); });
    els.otherSectionCards.innerHTML = otherHtml;
    els.otherSectionsHeading.hidden = !otherHtml;
    els.otherSectionsNote.hidden = !otherHtml;

    var genHtml = "";
    if (result.isYouth) genHtml += generalCardHtml("youth", offencesData.general.youth, true);
    genHtml += generalCardHtml("arrest", offencesData.general.arrest, false);
    genHtml += generalCardHtml("search", offencesData.general.search, false);
    genHtml += generalCardHtml("seizure", offencesData.general.seizure, false);
    genHtml += generalCardHtml("privacy", offencesData.general.privacy, false);
    els.generalCards.innerHTML = genHtml;

    // fill in statute text bodies (kept out of innerHTML above to use textContent safely)
    statuteBlocksToFill.forEach(function(b){
      var node = document.getElementById(b.uid);
      if (node) node.textContent = b.text;
    });

    wireCardToggles();
    els.mainScroll.scrollTo({ top: els.resultsSection.offsetTop - 60, behavior: "smooth" });
  }

  function wireCardToggles(){
    document.querySelectorAll("[data-toggle]").forEach(function(head){
      head.onclick = function(){
        var card = head.closest(".card");
        card.classList.toggle("open");
      };
    });
    document.querySelectorAll(".statute-toggle").forEach(function(btn){
      btn.onclick = function(e){
        e.stopPropagation();
        var target = document.getElementById(btn.getAttribute("data-target"));
        if (!target) return;
        var nowOpen = target.classList.toggle("open");
        var openLabel = btn.getAttribute("data-open-label");
        var closedLabel = btn.getAttribute("data-closed-label");
        if (openLabel && closedLabel) btn.querySelector("span").textContent = nowOpen ? openLabel : closedLabel;
      };
    });
    document.querySelectorAll(".simple-toggle").forEach(function(btn){
      btn.onclick = function(e){
        e.stopPropagation();
        var target = document.getElementById(btn.getAttribute("data-target"));
        if (target) target.classList.toggle("open");
      };
    });
  }

  // ---------- Wiring ----------

  function autosize(){
    els.promptInput.style.height = "auto";
    els.promptInput.style.height = Math.min(els.promptInput.scrollHeight, 160) + "px";
    els.clearBtn.hidden = !els.promptInput.value;
  }

  function doSearch(){
    var val = els.promptInput.value.trim();
    if (!val) return;
    if (!dataReady){
      els.searchBtn.innerHTML = '<span class="spinner"></span>Loading statutes…';
      loadAll().then(function(){
        els.searchBtn.textContent = "Search";
        render(val, runSearch(val));
      });
      return;
    }
    render(val, runSearch(val));
  }

  function init(){
    els.mainScroll = $("mainScroll");
    els.promptInput = $("promptInput");
    els.clearBtn = $("clearBtn");
    els.searchBtn = $("searchBtn");
    els.resultsSection = $("resultsSection");
    els.resultsMeta = $("resultsMeta");
    els.offenceCards = $("offenceCards");
    els.otherSectionCards = $("otherSectionCards");
    els.otherSectionsHeading = $("otherSectionsHeading");
    els.otherSectionsNote = $("otherSectionsNote");
    els.generalCards = $("generalCards");
    els.emptyState = $("emptyState");
    els.introOverlay = $("introOverlay");
    els.introOkBtn = $("introOkBtn");

    els.promptInput.addEventListener("input", autosize);
    els.promptInput.addEventListener("keydown", function(e){
      if (e.key === "Enter" && !e.shiftKey){ e.preventDefault(); doSearch(); }
    });
    els.clearBtn.addEventListener("click", function(){
      els.promptInput.value = ""; autosize(); els.promptInput.focus();
    });
    els.searchBtn.addEventListener("click", doSearch);

    document.querySelectorAll(".chip").forEach(function(chip){
      chip.addEventListener("click", function(){
        els.promptInput.value = chip.getAttribute("data-ex");
        autosize();
        doSearch();
      });
    });

    var seenIntro = false;
    try { seenIntro = localStorage.getItem("ol_seen_intro") === "1"; } catch(e){}
    if (seenIntro) els.introOverlay.hidden = true;
    els.introOkBtn.addEventListener("click", function(){
      els.introOverlay.hidden = true;
      try { localStorage.setItem("ol_seen_intro", "1"); } catch(e){}
    });

    loadAll();

    if ("serviceWorker" in navigator){
      navigator.serviceWorker.register("service-worker.js").catch(function(){});
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
