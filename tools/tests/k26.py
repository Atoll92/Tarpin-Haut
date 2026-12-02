import os
errs = []; page.on('pageerror', lambda e: errs.append(str(e)))
await page.wait_for_timeout(1500)
await page.evaluate("__game.startGame()"); await page.wait_for_timeout(800)
print('start', await page.evaluate("JSON.stringify({ state: __game.game.state, mr: !!window.MediaRecorder })"))
await page.evaluate("__game.clip.len = 3; __game.clipToggle()")
async with page.expect_download(timeout=60000) as dl:
    await page.wait_for_timeout(4500)
d = await dl.value; await d.save_as('/home/claude/test/k26-clip.bin'); print('clip', d.suggested_filename, os.path.getsize('/home/claude/test/k26-clip.bin'), await page.evaluate("JSON.stringify({ on: __game.clip.on, type: __game.clip.rec.mimeType, toast: document.getElementById('toast').textContent })"), errs)
