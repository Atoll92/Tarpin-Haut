await page.wait_for_timeout(2500)
await page.evaluate("__game.setQuality('medium', true)")
r = await page.evaluate("""async () => { await __game.setLevel('marseille'); const k = __game.city.kiosque; return JSON.stringify(k ? { x: k.x, z: k.z, y: k.y, top: k.top } : null); }""")
print(r)
import json; k = json.loads(r)
await page.evaluate("document.getElementById('menu').style.display='none'; document.getElementById('osd').hidden = true")
for name, pos, look in [('near', [k['x'] + 4.5, k['y'] + 1.6, k['z'] + 3.0], [k['x'], k['y'] + 1.3, k['z']]), ('far', [k['x'] + 14, k['y'] + 5, k['z'] + 9], [k['x'], k['y'] + 1.2, k['z']])]:
    await page.evaluate(f"__game.game.shot = {{ pos: {pos}, look: {look}, fov: 60 }}")
    await page.wait_for_timeout(6000); await page.screenshot(path=f'/home/claude/test/kq-{name}.png')
