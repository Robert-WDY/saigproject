from playwright.sync_api import sync_playwright
from pathlib import Path
from io import BytesIO
from PIL import Image,ImageDraw
import json
root=Path(__file__).resolve().parents[1]
with sync_playwright() as m:
    b=m.chromium.launch()
    p=b.new_page()
    p.goto((root/'index.html').as_uri())
    p.wait_for_selector('.card')
    p.select_option('#mode','field')
    p.wait_for_selector('#mode:enabled')
    def board(color):
        img=Image.new("RGB",(800,500),(226,226,222))
        draw=ImageDraw.Draw(img)
        draw.rectangle((150,100,649,399),fill=(250,250,250))
        draw.rectangle((200,150,599,349),fill=color)
        buf=BytesIO()
        img.save(buf,'PNG')
        return dict(name='board.png',mimeType='image/png',buffer=buf.getvalue())
    card=p.locator('[data-id="A01"]')
    card.locator('button').click()
    p.locator('[data-kind="reference"]').set_input_files(board((154,22,28)))
    p.wait_for_selector('#export:enabled')
    results=[]
    for color,expected in [((148,20,20),'已完成'),((250,250,250),'不符待核'),((19,107,178),'不符待核')]:
        card.locator('input').set_input_files(board(color))
        p.wait_for_selector('#export:enabled')
        results.append([color,expected,card.locator('.badge').inner_text()])
    print(json.dumps(results,ensure_ascii=False))
    card.locator('input').set_input_files(dict(name='invalid.jpg',mimeType='image/jpeg',buffer=b'bad'))
    p.wait_for_selector('#export:enabled')
    assert '无法解码' in p.locator('#toast').inner_text()
    assert card.locator('.badge').inner_text()==results[-1][-1]
    assert all(e==v for _,e,v in results)
    b.close()