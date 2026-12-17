"""Train a small text classifier and compare reports against earlier cases."""
import csv
import json
import math
import re
import unicodedata
from collections import Counter
from datetime import datetime
from pathlib import Path

DATA = Path(__file__).parent / "data"
glossary = json.loads((DATA / "glossary.json").read_text(encoding="utf8"))
WORDS = {**glossary["ta"], **glossary["tanglish"]}
TOPICS = {
    "sewage": r"sewage|sewer\w*|drain\w*|wastewater|manhole",
    "leak": r"leak\w*|burst|dripping|drips|seeping|gushing|ruptured|spraying",
    "outage": r"power cut|electricity supply|blackout|outage|voltage|current",
    "water": r"water|taps?|pipeline|pipe|faucet|pressure|tanker",
    "footpath": r"footpath\w*|sidewalk|pavement|walkway|paving",
    "road": r"pothole\w*|road\w*|asphalt|crater|tarmac|street surface|carriageway",
    "lamp": r"street\s?(light|lamp)s?|lamp\w*",
    "wire": r"cable\w*|wires?|wiring|sparks?|sparking|transformer|power line|electric pole",
    "power": r"power|electricity",
    "garbage": r"rubbish|trash|bins?|refuse|garbage|litter|waste|dump\w*",
    "mosquito": r"mosquito\w*|larvae|dengue",
    "illness": r"fever\w*|illness|vomiting|sick|diarrhoea|infection|nausea|unwell",
    "clinic": r"ambulance|paramedic\w*|clinic|medical|hospital|medicin\w*|vaccine\w*|dispensary|nurse",
    "theft": r"pickpocket\w*|theft\w*|stolen|stealing|stole|robbery|burglar\w*|thieves|snatch\w*|break.in",
    "patrol": r"police|patrol\w*|threat\w*|harass\w*|fight\w*|intimidat\w*|assault\w*|brawl|trespass\w*"
}
RELATED = [{"leak","road"}, {"sewage","illness"}, {"garbage","mosquito"}]
ANSWERS = {"Never stopped":"Suspected unresolved", "Stopped, then returned":"Possible recurrence",
           "Unsure":"Uncertain"}
LINKABLE = {"Open repeat", "Suspected unresolved", "Possible recurrence", "Cross-department"}


def read_csv(name):
    with (DATA / name).open(encoding="utf8") as file:
        return list(csv.DictReader(file))


# Common function words varied by template and biased the department score.
STOP_WORDS = set("a an the is are has was have were at near of in from on to our we i this that by please it".split())


def tokens(text):
    words = re.findall(r"[\w\u0b80-\u0bff]+", unicodedata.normalize("NFKC", text).lower())
    cleaned = " ".join(WORDS.get(word, word) for word in words)
    topic = next((key for key, pattern in TOPICS.items()
                  if re.search(r"\b(" + pattern + r")\b", cleaned)), "")
    # Give an explicit issue phrase more weight than filler words.
    content = [word for word in cleaned.split() if word not in STOP_WORDS]
    return topic, content + (["issue_" + topic] * 2 if topic else [])


class Classifier:
    """Multinomial Naive Bayes with add-one smoothing."""
    def __init__(self, rows):
        self.words = {}
        self.counts = Counter()
        documents = Counter()
        for row in rows:
            if row["split"] != "train":
                continue
            label = row["department"]
            _, terms = tokens(row["text"])
            self.words.setdefault(label, Counter()).update(terms)
            self.counts[label] += 1
            documents.update(set(terms))
        total = sum(self.counts.values())
        self.idf = {w: 1 + math.log((total+1)/(count+1)) for w,count in documents.items()}

    def predict(self, terms):
        scores = {}
        for label, counts in self.words.items():
            log_p = math.log(self.counts[label] / sum(self.counts.values()))
            divisor = sum(counts.values()) + len(self.idf)
            for word in terms:
                if word in self.idf:
                    log_p += math.log((counts[word]+1) / divisor)
            scores[label] = log_p
        weights = {k: math.exp(v-max(scores.values())) for k,v in scores.items()}
        return sorted([(k,v/sum(weights.values())) for k,v in weights.items()], key=lambda x:-x[1])

    def vector(self, terms):
        values = {w: n*self.idf[w] for w,n in Counter(terms).items() if w in self.idf}
        length = math.sqrt(sum(v*v for v in values.values())) or 1
        return {w:v/length for w,v in values.items()}


HAZARDS = {
    "Critical": r"\b(?:exposed (?:live |electric(?:al)? )?(?:wire|cable)s?|live (?:wire|cable)s?|active fire|ambulance (?:is )?(?:needed|required)|on fire|fire (?:broke out|is spreading|started)|sparking|immediate (?:danger|injury risk)|someone (?:is )?injured|armed assault|person (?:has )?collapsed|electric shock|flames|thee pidichu)\b|தீ பிடித்துள்ளது|மின்சாரம் தாக்கியது|உடனடி ஆபத்து",
    "High": r"\b(?:for (?:[2-9]|\d{2,}|two|three|four|five|several) days|no (?:drinking )?water|no electricity|without (?:power|water)|road (?:is )?blocked|impassable|sewage (?:is )?overflow\w*|rapidly worsening|multiple families|several (?:people|residents) (?:are )?sick|violent threats?|threatening|rendu naal|thanni varala)\b|இரண்டு நாட்களாக|தண்ணீர் வரவில்லை|கழிவுநீர் வழிகிறது"
}


def urgency(text):
    note = "No escalation phrase found. Verify manually."
    for level, pattern in HAZARDS.items():
        for found in re.finditer(pattern, text, re.I):
            before = text[:found.start()].lower()
            after = text[found.end():].lower()
            if (re.search(r"\b(no|not|never|was|were|without|no longer)(\s+\w+){0,2}\s*$", before)
                    or re.match(r"\s*((is|was|has been|now) )?(not|removed|resolved|fixed|repaired|out\b|இல்லை|illa)", after)):
                note = "Check possible negation or past risk · " + found[0]
                continue
            return level, found[0]
    return "Normal", note


def place_score(a, b):
    def clean(s):
        return " ".join(s.casefold().split())
    for key in ["ward", "asset", "landmark"]:
        if a[key] and b[key] and clean(a[key]) != clean(b[key]):
            return -1
    if a["asset"] and b["asset"]:
        return 1
    if a["ward"] and b["ward"] and a["landmark"] and b["landmark"]:
        return .85
    return 0


def analyse(model, report, history, answer=""):
    text = report["text"]
    topic, terms = tokens(text)
    routes = model.predict(terms)
    priority, reason = urgency(text)
    first = re.split(r"(?<=[.!?])\s+", " ".join(text.split()))[0]
    summary = " ".join(first.split()[:22])[:170]
    if priority == "Critical" and reason.casefold() not in summary.casefold():
        summary = " ".join(summary.split()[:14]) + " / " + reason
    if report["landmark"] and report["landmark"].lower() not in summary.lower():
        summary += " · " + report["landmark"]
    vector = model.vector(terms)
    matches = {}
    for old in history:
        if old["reported"] >= report["reported"]:
            continue
        loc = place_score(report, old)
        if loc <= 0:
            continue
        days = (datetime.fromisoformat(report["reported"]) - datetime.fromisoformat(old["reported"])).total_seconds()/86400
        previous, words = tokens(old["text"])
        cross = {topic, previous} in RELATED and days <= 7 and old["department"] != routes[0][0]
        if not cross and (not topic or topic != previous):
            continue
        other = model.vector(words)
        cosine = sum(v * other.get(w, 0) for w,v in vector.items())
        recency = math.exp(-days/30)
        score = .55*cosine + .35*loc + .10*recency
        if not cross and score < .45:
            continue
        case = old["case_id"]
        closed = old["closed"] if old["closed"] < report["reported"] else ""
        candidate = dict(case=case, text=old["text"], department=old["department"], closed=closed,
                         reported=old["reported"], score=score, cosine=cosine, location=loc,
                         recency=recency, cross=cross, topic=previous, days=days)
        if case not in matches or score > matches[case]["score"]:
            matches[case] = candidate
    ranked = sorted(matches.values(), key=lambda item: (item["cross"], -item["score"]))
    best = ranked[0] if ranked else None
    question = False
    if not report["asset"] and not (report["ward"] and report["landmark"]):
        status = "Check location"
    elif not best:
        status = "New case"
    elif len(ranked)>1 and best["cross"] == ranked[1]["cross"] and best["score"]-ranked[1]["score"] < .08:
        status = "Check location"
    elif best["cross"]:
        status = "Cross-department"
    elif best["closed"]:
        question = True
        status = ANSWERS.get(answer, "Check restoration")
    else:
        status = "Open repeat"
    if answer and (answer not in ANSWERS or not question):
        raise ValueError("Review the current match before answering.")
    return dict(routes=routes[:2], topic=topic, priority=priority, reason=reason, summary=summary,
                matches=ranked[:5], question=question, outcome=status, can_link=status in LINKABLE)
