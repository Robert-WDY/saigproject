from browser import sync_playwright, service

with service() as base, sync_playwright() as pw:
    b = pw.chromium.launch()
    p = b.new_page()
    p.goto(base + "api/health")
    p.set_content(
        '<link rel="stylesheet" href="'
        + base
        + 'static/shop.css"><div class="kitchen"><main><div class="order-grid"></div></main></div>'
    )
    for width in [390, 680, 860, 960, 1380]:
        p.set_viewport_size(dict(width=width, height=840))
        sizes = []
        for count in [2, 1]:
            sizes.append(
                p.evaluate(
                    """count=>{const grid=document.querySelector('.order-grid');grid.innerHTML='<article class="order-card">待出餐</article>'.repeat(count);return grid.firstChild.offsetWidth}""",
                    count,
                )
            )
        print(width, sizes)
        assert sizes[0] == sizes[1]
