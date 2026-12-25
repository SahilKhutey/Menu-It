# P13-07-01 — Browser Support Policy

| Browser | Initial Support Target | Verification Method |
| :--- | :--- | :--- |
| Google Chrome | Current and previous stable | Playwright `chromium` + real browser |
| Microsoft Edge | Current and previous stable | Edge smoke test + Chromium coverage |
| Mozilla Firefox | Current and previous stable | Playwright `firefox` |
| Safari macOS | Current and previous major | Playwright `webkit` + real Safari |
| Safari iOS | Supported iOS versions | Playwright `mobile-safari` + physical iPhone/iPad |
| Chrome Android | Current supported Android versions | Playwright `mobile-chrome` + physical Android |
