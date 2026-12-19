from pathlib import Path
from playwright.sync_api import sync_playwright
url=(Path(__file__).resolve().parents[1]/'index.html').as_uri()
def act(p,a):
    p.locator(f'[data-act="{a}"]').first.click(timeout=2000)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    ctx=b.new_context()
    p,q=ctx.new_page(),ctx.new_page()
    for t in [p,q]:
        t.goto(url)
        act(t,'open:TT1231')
    act(p,'star:1')
    act(p,'submit')
    act(q,'star:4')
    act(q,'submit')
    p.reload()
    def vote():
        return p.evaluate("JSON.parse(localStorage.getItem('tuntun14.v1')).reviews.TT1231[0][0]")
    assert vote()==1, f'stale tab overwrote the locked rating with {vote()}'
    print('stale tab blocked')
    act(p,'open:TT1231')
    act(p,'switch:1')
    act(p,'star:5')
    act(p,'submit')
    assert '91.1 → 91.4' in p.locator('dialog').inner_text()
    assert '95.0 → 95.1' not in p.locator('dialog').inner_text()
    print('asymmetric ratings received correctly')
    act(p,'close')
    act(p,'users')
    act(p,'user:2')
    act(p,'page:1')
    act(p,'scope:全部模拟订单')
    act(p,'open:TT1231')
    assert not p.locator('[data-act="submit"]').count()
    print('third party cannot rate')
    b.close()
