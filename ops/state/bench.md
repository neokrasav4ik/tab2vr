# STATE: Стенд (Ubuntu-мастерская)
Обновлено: 21.12.2026 (заготовка от Стратега)

## Сейчас
Машина осмотрена (21.12), ничего не установлено.
Ubuntu 26.04.1, ядро 7.0, i7-12700K, 61 ГБ RAM, 280 ГБ свободно, Intel UHD 770, GNOME/Wayland, DISPLAY=:0, не спит.
Есть: git 2.53, node 22.24, npm 10.9, python 3.14, ffmpeg 8, gh 2.46 (авторизован https как neokrasav4ik), Xvfb/xvfb-run.
Нет: Chrome/Chromium, Playwright, pnpm, docker. Глобальные git user.name/email не заданы.

## Следующий шаг
Когда у Разработчика ядра будет первый PR с e2e:
1. Клонировать репозиторий в `~/tab2vr` (gh repo clone), `npm ci`, `npx playwright install chromium`.
2. git user.name / user.email — спросить Den'а (не использовать его личную почту без спроса; можно noreply GitHub).
3. Прогнать e2e на фикстурах, потом открыть Ridgeline с расширением и снять SBS-скриншот.
Remote Control запускать с папкой `~/tab2vr` (21.12 сессия ошибочно стартовала в `~/aibrush` — чужой проект, не трогать).

## Заявки от других ролей
—

## Ловушки
- Папки `~/aibrush`, `~/aibrief`, `~/kritAI`, `~/aipainter`, `~/pixoil.art` — другие проекты Den'а, не трогать.
- Браузер в фоне душит rAF → запускать в видимом окне или под xvfb.
