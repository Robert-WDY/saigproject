"""Offline negative checks for browser evidence linkage, no API traffic."""
from playwright.sync_api import sync_playwright
from pathlib import Path

with sync_playwright() as pw:
    browser=pw.chromium.launch()
    page=browser.new_page()
    page.context.set_offline(True)
    page.goto((Path(__file__).resolve().parent/'www/index.html').as_uri()+'?sample=3')
    page.wait_for_selector('.online.focus')
    tests=page.evaluate("""()=>{
      const cases={
        missingTurn:r=>r.plans[0].fact='T9',
        emptyHash:r=>r.sources[0].hash='',
        unrelatedDomain:r=>r.sources[0].url='https://example.invalid/',
        unknownQuery:r=>r.sources[0].query='madeup',
        duplicate:r=>r.sources[0].url=r.sources[1].url,
        missingInputs:r=>r.used=[],
        unknownSource:r=>r.plans[2].ref=99,
        invalidPassage:r=>r.plans[0].passage='foo',
        missingTimestamp:r=>r.at=null
      };
      return Object.entries(cases).map(([name,mutate])=>{
        const r=structuredClone(webSamples[2].report), body=structuredClone(current.body);
        mutate(r);
        try {withResearch(body,r)} catch(e){return [name,e.message==='verification']}
        return [name,false]
      })
    }""")
    assert len(tests)==9 and all(rejected for _,rejected in tests),tests
    print(tests)
    browser.close()
