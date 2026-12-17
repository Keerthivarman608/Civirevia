"""Run with python -m unittest -v. Tests never touch the live SQLite file."""
import unittest
from collections import Counter
from database import connect, get_report, history, register, review, setup, validate
from model import Classifier, analyse, read_csv, urgency
from evaluate import evaluate

ROWS = read_csv("petitions.csv")
MODEL = Classifier(ROWS)
PAST = read_csv("cases.csv")
REPORT = dict(text="School gate pakkathula pipe leak aagudhu.", ward="W07",
              landmark="Lotus School Gate A", asset="PIPE-W07-014", reported="2026-12-18T09:40")


class TriageTests(unittest.TestCase):
    def test_split_and_examples(self):
        self.assertEqual(Counter(x["split"] for x in ROWS), {"train":144,"validation":48,"test":48})
        self.assertEqual(len(MODEL.words),6)
        groups = {x["case_id"] for x in ROWS}
        self.assertEqual(len(groups),120)
        for case in groups:
            self.assertEqual(len({x["split"] for x in ROWS if x["case_id"]==case}),1)
        probes = read_csv("checks.csv")
        self.assertEqual(len(set(x["text"] for x in probes)),36)
        self.assertFalse({x["text"] for x in probes} & {x["text"] for x in ROWS})

    def test_language(self):
        r=analyse(MODEL,REPORT,PAST)
        self.assertEqual(r["routes"][0][0], "Water Supply")
        self.assertEqual(r["matches"][0]["case"],"W-041")
        self.assertEqual(analyse(MODEL,dict(REPORT,text="குப்பை தொட்டி நிரம்பியுள்ளது."),PAST)["routes"][0][0],"Sanitation")

    def test_restoration(self):
        for ans, expected in [("","Check restoration"),("Never stopped","Suspected unresolved"),
                              ("Stopped, then returned","Possible recurrence"),("Unsure","Uncertain")]:
            result=analyse(MODEL,REPORT,PAST,ans)
            self.assertEqual(result["outcome"],expected)

    def test_as_of_report(self):
        q=dict(REPORT,reported="2026-12-15T09:00")
        self.assertEqual(analyse(MODEL,q,PAST)["outcome"],"Open repeat")
        self.assertFalse(analyse(MODEL,dict(q,reported="2026-12-14T08:30"),PAST)["matches"])

    def test_location(self):
        self.assertFalse(analyse(MODEL,dict(REPORT,ward="W12"),PAST)["matches"])
        self.assertEqual(analyse(MODEL,dict(REPORT,asset="",landmark=""),PAST)["outcome"],"Check location")

    def test_new_hazard(self):
        q=dict(REPORT,text=REPORT["text"]+" A live wire is exposed.")
        r=analyse(MODEL,q,PAST)
        self.assertEqual(r["priority"],"Critical")
        self.assertIn("live wire",r["summary"])
        self.assertEqual(urgency("No exposed wire, only a broken lamp.")[0],"Normal")

    def test_cross_service_window(self):
        q=dict(REPORT,text="The road has a crack next to the school.",asset="")
        self.assertEqual(analyse(MODEL,q,PAST)["outcome"],"Cross-department")
        self.assertFalse(analyse(MODEL,dict(q,reported="2026-12-27T10:00"),PAST)["matches"])

    def test_validation(self):
        for change in [dict(text=" "), dict(text="a"*2001), dict(ward="W00"), dict(text="Call 9876543210")]:
            with self.assertRaises(ValueError):
                validate(dict(REPORT,**change))

    def test_save_and_double_click(self):
        db=connect(":memory:")
        self.addCleanup(db.close)
        setup(db)
        form=dict(token="test-12345678", report=REPORT, action="Approved", department="Water Supply",
                  outcome="Possible recurrence",answer="Stopped, then returned",candidate="W-041")
        with db:
            first = review(db,MODEL,form)
        with db:
            self.assertEqual(first, review(db,MODEL,form))
        self.assertEqual(len(register(db)),9)
        item=get_report(db,first["id"])
        self.assertEqual(item["text"],REPORT["text"])
        self.assertNotEqual(item["case_id"],"W-041")
        self.assertTrue(next(r for r in history(db) if r["case_id"]=="W-041")["closed"])

    def test_scoring_counts(self):
        results=evaluate(MODEL,ROWS)
        self.assertEqual((results["reports"],results["first"],results["followups"]),(48,24,24))
        self.assertEqual(len(results["errors"])+results["after"],24)


if __name__=="__main__":
    unittest.main()
