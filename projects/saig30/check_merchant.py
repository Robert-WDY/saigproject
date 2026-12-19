"""Browser regression for a simulated merchant and a visitor, without publishing online."""

from test_ui import HERE, checks, expect, live, site, sync_playwright


def run():
    assert not live
    with site() as base, sync_playwright() as p:
        b = p.chromium.launch(args=["--no-proxy-server"])
        owner = b.new_page(viewport={"width": 1366, "height": 960})
        visitor = b.new_page(viewport={"width": 375, "height": 844}, is_mobile=True, has_touch=True)
        errors = []
        for page in [owner, visitor]:
            page.set_default_timeout(6000)
            page.on("pageerror", lambda error: errors.append(str(error)))
        owner.goto(base + "?template=paper")
        owner.wait_for_selector("#dashName", timeout=7000)
        for w in (320, 390, 768, 960, 1366):
            owner.set_viewport_size({"width": w, "height": 900})
            checks(owner)
        owner.fill("[name=name]", "半页书房")
        owner.fill("[name=phone]", "1234")
        owner.click("#quickSave")
        assert not owner.locator("[name=phone]").evaluate("el=>el.validity.valid")
        owner.fill("[name=phone]", "027-0000-0000")
        owner.fill("[name=place]", "武汉市江岸区黎黄陂路")
        owner.fill("[name=stall]", "巷尾 09 号")
        owner.locator("[data-field=spec]").first.fill("彩色印刷 · 双面")
        owner.locator("[data-field=description]").first.fill("背面可以写寄语。")
        owner.locator("#coverTools input").set_input_files(str(HERE / "www/market.webp"))
        owner.wait_for_selector(".coverImage", timeout=5000)
        owner.reload()
        owner.wait_for_selector(".coverImage")
        owner.click("#quickSave")
        owner.wait_for_selector("#updateShop", timeout=8000)
        url = owner.url
        assert "template" not in url
        visitor.goto(url)
        visitor.wait_for_selector(".storeInfo")
        checks(visitor)
        assert visitor.locator("#updateShop").count() == 0
        assert visitor.locator('a[href^="tel:"]').get_attribute("href") == "tel:02700000000"
        assert visitor.locator(".storeInfo a").first.get_attribute("href").startswith("https://uri.amap.com/")
        visitor.locator(".goods img,.goods .demoPic").first.click()
        expect(visitor.locator(".productSheet")).to_contain_text("背面可以写寄语。")
        visitor.click("#inquire")
        expect(visitor.locator("#send input")).to_have_value("想了解一下「江景明信片」")
        owner.click("#updateShop")
        owner.wait_for_selector("#manageQR")
        owner.click("#manageQR")
        expect(owner.locator(".poster input")).to_have_value(url)
        owner.click("#close")
        owner.locator(".item .down").first.click()
        owner.locator(".item .shelf").last.click()
        owner.locator("input[type=number]").first.fill("14")
        owner.fill("[name=stall]", "街角 A19")
        owner.select_option("select[name=status]", "paused")
        expect(owner.locator("#onShelf")).to_have_text("2 款上架")
        owner.evaluate("window.scrollTo(0,0)")
        owner.screenshot(path=HERE.parent / "state/saig30-qa/dashboard.png")
        admin = owner.url
        visitor.goto(admin)
        visitor.wait_for_selector("p.status")
        assert visitor.locator("#edit").count() == 0
        owner.click("#quickSave")
        owner.wait_for_selector("#updateShop")
        assert owner.url == url
        visitor.goto(url)
        visitor.wait_for_selector(".goods")
        assert visitor.locator(".goods article").count() == 2
        expect(visitor.locator(".goods b").first).to_have_text("¥14")
        expect(visitor.locator(".storeInfo")).to_contain_text("街角 A19")
        expect(visitor.locator(".banner")).to_contain_text("暂停营业")
        owner.click("#mine")
        owner.click(".manageLink")
        owner.wait_for_selector("#manageQR")
        expect(owner.locator(".item")).to_have_count(3)
        owner.locator(".item .shelf").last.click()
        owner.click("#demoPhone")
        owner.click("#quickSave")
        owner.wait_for_selector("#updateShop")
        visitor.reload()
        visitor.wait_for_selector(".goods")
        expect(visitor.locator(".goods article")).to_have_count(3)
        expect(visitor.locator('a[href^="tel:"]')).to_have_count(0)
        assert not errors, errors
        print(
            "Merchant, phone validation, cover, preview, pause, item visibility, permissions, stable URL and prices passed."
        )
        b.close()


if __name__ == "__main__":
    run()
