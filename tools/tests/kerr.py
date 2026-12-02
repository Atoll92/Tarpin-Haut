await page.wait_for_timeout(1500)
print('GAME', await page.evaluate("typeof __game"))
print('LOGS', [l[:500] for l in logs if 'ERR_FAILED' not in l][:6])
