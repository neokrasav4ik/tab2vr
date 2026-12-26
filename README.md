# tab2vr

**Play three.js and WebGPU browser games in PCVR, even if they have no VR mode.** tab2vr is a free extension for Chrome and Edge on Windows, still in beta. It puts you inside the page's 3D scene and maps the game to your controllers.

**[How to install](#install)** · [Before you start](#before-you-start) · [Known problems](#known-problems) · [Report a problem](#report-a-problem)

## Supported sites

70 games and sites, by genre. Click a genre to open its list.

<details>
<summary><b>Racing and rally (19)</b></summary>

- [Gravel Rally](https://games.deni.io/games/rally/?grade=off): rally against the clock on stages modelled on real roads, gravel and tarmac, with cars from old classics to WRC. Open it by this link: `?grade=off` turns off the game's darkened corners, which make one eye darker in VR. Press **Enter VR** in the menu or on the stage: while a stage loads, you wait in a dark room, and VR goes on when it is ready. Main menu in the pause takes you back for another stage or car, and VR goes on; All games there ends VR. Triggers: gas and brake, left stick: steer, A: handbrake, right stick: look around, Y: next view (the third one is from inside the car), X: pause, B: put the car back on the road (costs 2 seconds), grips: change gear by hand (to go back to automatic: Options in the pause)<br><br><a href="https://games.deni.io/games/rally/?grade=off"><img src="pictures/gravel-rally.jpg" width="600" alt="Gravel Rally"></a>
- [Riffshift](https://riffshift.wasd.fly/): combat racing between the planets. Left stick: steer, right trigger: gas, left trigger: brake and reverse, right grip: boost, A: fire, B: drop a mine, left grip: handbrake, X: next camera, Y: pause. It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu). Until you choose a frame limit in the game, tab2vr turns the limit off; it stays off when you play without a headset<br><br><a href="https://riffshift.wasd.fly/"><img src="pictures/riffshift.jpg" width="600" alt="Riffshift"></a>
- [Voltane](https://playvoltane.com/play/): racing with radio-controlled cars. It needs a lot of memory: if it crashes, see [White picture or crashes](#white-picture-or-crashes). It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu). Until you choose a graphics preset in the game, tab2vr sets one without motion blur and most other flat-screen effects; it stays when you play without a headset<br><br><a href="https://playvoltane.com/play/"><img src="pictures/voltane.jpg" width="600" alt="Voltane"></a>
- [−34°](https://imperatoranton.github.io/severny-les/minus-34.html) \*: a winter rally at night, from behind the wheel. Choose **ENDLESS RALLY**<br><br><a href="https://imperatoranton.github.io/severny-les/minus-34.html"><img src="pictures/minus-34.jpg" width="600" alt="−34°"></a>
- [Samir Simulator](https://wollymonjac.github.io/Samir-Simulator/) \*: 3 km of hot dirt road from behind the wheel, with a co-driver who gets more anxious with every mistake. Choose **Drive the stage**. Triggers: gas and brake, A: handbrake, X: next camera, Y: pause and back, grips: change gear<br><br><a href="https://wollymonjac.github.io/Samir-Simulator/"><img src="pictures/samir-simulator.jpg" width="600" alt="Samir Simulator"></a>
- [World Night Ride](https://world-night-ride.pages.dev/) \*: a motorcycle ride at night, seen by the rider, through real streets of Taipei, Hong Kong, Bangkok, Shanghai and Kuala Lumpur. Choose the city and the route with the ray, **Start from here** starts the ride, and another city opens without leaving VR. Right trigger: throttle, left trigger: brake, left stick: change lane, right grip: next camera, X: flash the light, A: horn, Y: pause and back. It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu)<br><br><a href="https://world-night-ride.pages.dev/"><img src="pictures/world-night-ride.jpg" width="600" alt="World Night Ride"></a>
- [Grid Hour](https://gridhour.gg/) \*: night races along the waterfront, and free roaming<br><br><a href="https://gridhour.gg/"><img src="pictures/grid-hour.jpg" width="600" alt="Grid Hour"></a>
- [Apex Aeterna](https://tesana.com/game/apex-aeterna/play) \*: wild buggies race across alien deserts, with nitro, weapons and wrecks. The game is in a frame, so press **VR on this site and in the frame**, see [Games inside a frame](#games-inside-a-frame). Choose **START RACE** and wait until the race is there, then press **Enter VR**. Triggers: gas and brake, left stick: steer, A: handbrake, B: nitro, left grip: use an item, right grip: look back, Y: pause<br><br><a href="https://tesana.com/game/apex-aeterna/play"><img src="pictures/apex-aeterna.jpg" width="600" alt="Apex Aeterna"></a>
- [SHUTO](https://shuto-edenfall.tokengremlin.chatgpt.site/) \*: fast cars in a rainy neon Tokyo, with a map and a speedometer<br><br><a href="https://shuto-edenfall.tokengremlin.chatgpt.site/"><img src="pictures/shuto.jpg" width="600" alt="SHUTO"></a>
- [Kart Chaos](https://kartchaos.com/) \*: kart races with items to pick up and use, for one player against the computer or online. **Learn to Drive** starts a first race. Right trigger: gas, left trigger: brake, left stick: steer, Y: pause<br><br><a href="https://kartchaos.com/"><img src="pictures/kart-chaos.jpg" width="600" alt="Kart Chaos"></a>
- [Afterglow 86](https://afterglow86.com/) \*: a neon race through a night out of the eighties, on a road of light by the sea. Left stick: steer, triggers: gas and brake, left grip: boost, right grip: handbrake, Y: pause and back. During the race the pictures of the controllers also show a few words of the game's menu, such as START and FREE RUN: do not mind them<br><br><a href="https://afterglow86.com/"><img src="pictures/afterglow-86.jpg" width="600" alt="Afterglow 86"></a>
- [Iron Maw](https://iron-maw.vercel.app/) \*: armed cars race through a desert canyon full of fire and iron. Choose **START RACE**. Left stick: steer, triggers: gas and brake, Y: pause. Nitro, the weapon, the drift and the other views are in the ring: press the right stick and tilt it<br><br><a href="https://iron-maw.vercel.app/"><img src="pictures/iron-maw.jpg" width="600" alt="Iron Maw"></a>
- [Kitewake GP](https://kitewake-iron-skies.vercel.app/) \*: an arcade race of armed flying karts through a desert. Choose **START RACE**. Right trigger: gas, left trigger: brake, left stick: steer, left grip: boost, X: fire, Y: pause<br><br><a href="https://kitewake-iron-skies.vercel.app/"><img src="pictures/kitewake-gp.jpg" width="600" alt="Kitewake GP"></a>
- [Rokumon Racing](https://rokumongames.com/games/rokumon-racing/index.html) \*: circuit racing by the sea at sunset. Choose **ENTER GARAGE**, then **START RACE**. Right trigger: gas, left trigger: brake, left stick: steer, B: drift, X: boost, Y: pause<br><br><a href="https://rokumongames.com/games/rokumon-racing/index.html"><img src="pictures/rokumon-racing.jpg" width="600" alt="Rokumon Racing"></a>
- [Rushline](https://rushline-8zv.pages.dev/) \*: street races through a neon city at sunset, on wet roads and over a red bridge. Choose a car, then **RACE**. Left stick: steer, right trigger: gas, left trigger: brake, right grip: handbrake, left grip: nitro, B: camera, hold X: back on the track, Y: pause<br><br><a href="https://rushline-8zv.pages.dev/"><img src="pictures/rushline.jpg" width="600" alt="Rushline"></a>
- [Scandinavian Flick](https://chippingaround.itch.io/scandinavian-flick) \*: a realistic rally through snow and forest, with pace notes and a car that breaks. The game is in a frame: press **Run game** first, then see [Games inside a frame](#games-inside-a-frame). Choose **Start**, **Single stage**, **Drive this stage** and, when it is loaded, **Drive to the start**. Right trigger: gas, left trigger: brake and reverse, left stick: steer, B: handbrake, left grip + Y: next view, Y: pause<br><br><a href="https://chippingaround.itch.io/scandinavian-flick"><img src="pictures/scandinavian-flick.jpg" width="600" alt="Scandinavian Flick"></a>
- [GNAR](https://wheeler.build/gnar) \*: stunts with a friend in a shopping cart, on a car park full of ramps, bowling pins and things to crash into. Choose **FREE ROAM**, or a run against the score. Right trigger: push, left stick: steer, left trigger: brake, right grip: jump, left grip: run, A: use, B: crouch, X: bail out, a short press of the left stick: BLOW IT! while the game shows it, Y: back to the game's menu<br><br><a href="https://wheeler.build/gnar"><img src="pictures/gnar.jpg" width="600" alt="GNAR"></a>
- [Mini Formula](https://miniformula.com/) \*: small formula cars race through giant rooms, such as a bathroom. Press **Enter VR**, then point at **Quick Race**: the race opens on a new page, and VR goes on there. Right trigger: gas, left trigger: brake and reverse, left stick: steer, right grip: boost, A: DRS (after the first lap), B: back on the track, X: pit stop, Y: pause<br><br><a href="https://miniformula.com/"><img src="pictures/mini-formula.jpg" width="600" alt="Mini Formula"></a>
- [Globe Prix](https://globeprix.chyuang.com/) \*: formula racing on tracks in the shape of countries. Point at **Drive**; the menu can take a minute to get ready. The lap begins at full speed: if you have hit the wall while putting on the headset, press Y and choose **Restart**. Right trigger: gas, left trigger: brake, left stick: steer, Y: pause. After some laps the full game has to be bought<br><br><a href="https://globeprix.chyuang.com/"><img src="pictures/globe-prix.jpg" width="600" alt="Globe Prix"></a>

</details>

<details>
<summary><b>Driving around (4)</b></summary>

- [Planet-0 Drive](https://planet0drive.vercel.app/): drive a small rover across an endless alien planet, alone or with others online: find places and resources, race, carry cargo, tow stranded rovers. Right trigger: gas, left trigger: brake and reverse, left stick: steer, A: jump, B: brake, hold the right grip: boost, right stick to the right: cruise control, Y: next view, X: horn, hold X: inventory, left grip: tow line, hold the left grip: back to the start, press the right stick: turrets. In the flying Polaris the right stick goes up and down. Stop the rover to use the game's buttons (Quests, Locations, Settings) with the ray; press the left stick to close a menu or leave a race. The game's own FPS number in VR is twice the real one<br><br><a href="https://planet0drive.vercel.app/"><img src="pictures/planet0-drive.jpg" width="600" alt="Planet-0 Drive"></a>
- [Sundown Trails](https://sundowntrails.com/): a quiet drive through a valley. Triggers: gas and brake, left stick: steer, press it to pause; left grip: map, B: camera, Y: recover the car, right grip: headlights<br><br><a href="https://sundowntrails.com/"><img src="pictures/sundown-trails.jpg" width="600" alt="Sundown Trails"></a>
- [Hard Road](https://hardroad.xyz/) \*: 226 km of roads across a snowy island. Press **PLAY** on the page first, the first load takes a few minutes. It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu)<br><br><a href="https://hardroad.xyz/"><img src="pictures/hard-road.jpg" width="600" alt="Hard Road"></a>
- [Threejs-Punk Drive](https://threejspunk.com/) \*: a neon city in the rain. Y: the game's map and back, B: get out of the car. On foot pull the right trigger once, then walk with the left stick; A next to the car: get back in. The game has no pause of its own. It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu)<br><br><a href="https://threejspunk.com/"><img src="pictures/punk-drive.jpg" width="600" alt="Threejs-Punk Drive"></a>

</details>

<details>
<summary><b>Bikes, boards, skis and snowmobiles (8)</b></summary>

- [Ridgeline](https://ridgeline-mtb.vercel.app/): mountain bike runs down rocky trails, against the clock. Tricks, several trails and an online leaderboard<br><br><a href="https://ridgeline-mtb.vercel.app/"><img src="pictures/ridgeline.jpg" width="600" alt="Ridgeline"></a>
- [Bike NYC](https://bikenyc.netlify.app/): ride a bike through a big New York: streets, parks, tricks and things to find. Pick a place on the map with the left stick and land with A. Then left stick: steer, right trigger: pedal, left trigger: brake, A: jump, B: use (dock or change the bike, go inside), X: wheelie, Y: view over the bars or from behind, right stick: look around, press it: bell, left grip: skid, right grip: stand on the pedals, press the left stick: pause. It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu). The game is heavy and draws only about 30 new pictures of the street a second, on a flat screen too, so the street moves less smoothly than your head. A lower **Resolution** hardly helps<br><br><a href="https://bikenyc.netlify.app/"><img src="pictures/bike-nyc.jpg" width="600" alt="Bike NYC"></a>
- [Golden Hour Skatepark](https://starknightt.github.io/skate-park/): a small skatepark by the sea at sunset, no goals and no clock. You see the skater from behind, and he keeps rolling by himself. Left stick: steer, up and down for faster and slower, A: jump, and a flip in the air, X: flip trick, B: grind a rail or a ledge, right grip: ride on two wheels, Y: he skates by himself, or you take over, left trigger: next time of day, right stick: turn the camera, press it to put the camera back behind him, left grip: menu, hold the left grip: back to the start, right trigger: help. The game lowers its own graphics when it runs slowly: to keep the best picture, set Graphics to High in its menu.<br><br><a href="https://starknightt.github.io/skate-park/"><img src="pictures/skatepark.jpg" width="600" alt="Golden Hour Skatepark"></a>
- [Shopify BFCM](https://bfcm.shopify.com/): skateboarding through a bright city by the sea, seen from behind the skater. The page opens on a live globe of Black Friday sales: point at **Play the BFCM game** and pull the trigger. Left stick: push and steer, A, B, X or a trigger: jump, right stick: camera, Y: back to the globe. It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu)<br><br><a href="https://bfcm.shopify.com/"><img src="pictures/shopify-bfcm.jpg" width="600" alt="Shopify BFCM"></a>
- [Ski the Alps](https://ski.freeappycontent.com/) \*: ski down real runs in Zermatt, Ischgl, Laax and Hoch-Ybrig, in sun, fog, storm or moonlight. First pick a picture and wait until you stand on the snow, the first load takes a minute; then press **Enter VR**. Left stick: turn and brake, right trigger: faster, right grip: hold and let go to jump, left grip: a trick, B: look back, X held: back on the run, Y: pause. "Main menu" in the game leads to a page without 3D, so VR ends there: pick a run and enter VR again. The link opens the game itself; on [its page at AppBrain](https://games.appbrain.com/game/ski) it is in a frame that allows no VR<br><br><a href="https://ski.freeappycontent.com/"><img src="pictures/ski-the-alps.jpg" width="600" alt="Ski the Alps"></a>
- [Snowline Rivals](https://snowline.freesoul.games/) \*: snowboard runs down a mountain against the clock. Choose **CLICK TO RIDE**<br><br><a href="https://snowline.freesoul.games/"><img src="pictures/snowline-rivals.jpg" width="600" alt="Snowline Rivals"></a>
- [Whitefall](https://snowmobile.pplx.app/) \*: a snowmobile in deep snow among firs and high peaks. Choose **START RIDE**. Left stick: steer, triggers: gas and brake, A: jump off the snow, in the air B: front flip, X: backflip, press the left stick: a trick without feet, Y: pause and back<br><br><a href="https://snowmobile.pplx.app/"><img src="pictures/whitefall.jpg" width="600" alt="Whitefall"></a>
- [DESCENT](https://bmx-racer.vercel.app/) \*: fast downhill on a BMX. The game takes its time: it may stand still for a minute or more while it loads, so press **Enter VR** when the ride is on the screen. Left stick: steer, right trigger: pedal, left trigger: brake, B: boost, A: crouch, X: trick, press the left stick: look back, press the right stick: next camera, Y: pause and back<br><br><a href="https://bmx-racer.vercel.app/"><img src="pictures/descent.jpg" width="600" alt="DESCENT"></a>

</details>

<details>
<summary><b>Shooters and fights (6)</b></summary>

- [Dead Headway](https://dead-headway.vercel.app/): first-person shooter in a flooded subway station at night: restore the power, take the recorder off the train and get out alive. Your right hand aims, your head looks around freely. Right trigger: shoot, left trigger: aim down the sights, right grip: reload, B: other gun, left stick: walk (forward is where the gun points), left grip: run, right stick: turn, up to jump, down to crouch, A: use, X: flashlight, press the left stick: grenade, Y: pause. A small white cross shows where the shot goes. Scopes don't magnify in VR<br><br><a href="https://dead-headway.vercel.app/"><img src="pictures/dead-headway.jpg" width="600" alt="Dead Headway"></a>
- [HELL DEBUG](https://html-classic.itch.zone/html/21740611/index.html): a voxel shooter in the spirit of DOOM: a small crab with a shotgun clears a server hell of bugs, four areas and a boss. In Russian. It also works on [its itch.io page](https://srtnk.itch.io/hell-debug): press **Run game** there first, then see [Games inside a frame](#games-inside-a-frame). Your right hand aims, your head looks around freely. Right trigger: shoot, left trigger or right grip: claw, also finishes off weak enemies, left stick: walk, right stick: turn, A: jump, left grip: dash, B: next weapon, Y: pause<br><br><a href="https://html-classic.itch.zone/html/21740611/index.html"><img src="pictures/hell-debug.jpg" width="600" alt="HELL DEBUG"></a>
- [Hollow Wake](https://hollow-wake.tokengremlin.chatgpt.site/) \*: fight your way through a dark spaceship in heavy armour, seen from behind. Choose **NEW GAME**. Your right hand aims<br><br><a href="https://hollow-wake.tokengremlin.chatgpt.site/"><img src="pictures/hollow-wake.jpg" width="600" alt="Hollow Wake"></a>
- [RUPTURE](https://rupture.al3d.chatgpt.site/) \*: fist fights and guns against waves of enemies in a dark yard<br><br><a href="https://rupture.al3d.chatgpt.site/"><img src="pictures/rupture.jpg" width="600" alt="RUPTURE"></a>
- [FRAGBYTE](https://fragbyte.fun/) \*: a shooter drawn with ink lines on paper, with waves of enemies. Close the first window with **CONTINUE TO GAME**, then choose **PLAY OFFLINE**<br><br><a href="https://fragbyte.fun/"><img src="pictures/fragbyte.jpg" width="600" alt="FRAGBYTE"></a>
- [OVERDEEP](https://playoverdeep.pages.dev/) \*: a shooter on a planet where water falls up and the ocean is the sky. The first start takes the longest: wait until the button says **Start the walk**, enter VR and choose it with the ray. Right trigger: shoot, left trigger: aim, left stick: walk, right stick: turn, left grip: run, right grip: reload, X: jump, B: crouch and slide, Y: pause; to go on, choose **Go on** with the ray. It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu)<br><br><a href="https://playoverdeep.pages.dev/"><img src="pictures/overdeep.jpg" width="600" alt="OVERDEEP"></a>

</details>

<details>
<summary><b>Zombies and survival (5)</b></summary>

- [Survive The Night](https://survivethenightgame.com/): zombie survival for one player or a team: search for supplies by day, build and hold out at night. Start a game on the PC screen (first time: **Play tutorial**, you play it alone), and press **Enter VR** when you see the 3D world. Your right hand aims, your head looks around freely. Right trigger: shoot or hit, left trigger: aim, right grip: reload, B: next weapon, hold B: heal, A: use and pick up, X: flashlight, hold X: map, Y: inventory, left stick: walk (forward is where your hand points), left grip: run, right stick: turn, up to jump, down to crouch. Press the right stick: hammer, then the right trigger opens the building wheel; press it again to put the hammer away. Press the left stick: pause. In the inventory, a double click uses or equips a thing. The woods are dark on the flat screen, too: the flashlight helps<br><br><a href="https://survivethenightgame.com/"><img src="pictures/survive-the-night.jpg" width="600" alt="Survive The Night"></a>
- [Unburied](https://unburied.inkwave.workers.dev/) \*: zombies storm your bunker, board up the windows. Choose **SOLO**<br><br><a href="https://unburied.inkwave.workers.dev/"><img src="pictures/unburied.jpg" width="600" alt="Unburied"></a>
- [Undead Siege](https://itsababseh.github.io/undead-siege-3d/) \*: waves of zombies, buy and find better guns<br><br><a href="https://itsababseh.github.io/undead-siege-3d/"><img src="pictures/undead-siege.jpg" width="600" alt="Undead Siege"></a>
- [Till Dark](https://till-dark.vercel.app/) \*: a walk out of a rainy forest before night falls, and you are not alone there. It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu)<br><br><a href="https://till-dark.vercel.app/"><img src="pictures/till-dark.jpg" width="600" alt="Till Dark"></a>
- [Until She Wakes](https://untilshewakes.vercel.app/) \*: a shooter from behind cover, in a dark suburb full of the dead. Choose **HORDE** or **STORY** before you press **Enter VR**. Aim with the right hand, right trigger: fire, Y: pause<br><br><a href="https://untilshewakes.vercel.app/"><img src="pictures/until-she-wakes.jpg" width="600" alt="Until She Wakes"></a>

</details>

<details>
<summary><b>Open-world adventures (5)</b></summary>

- [London Rush](https://www.londonrush.online/): drive and walk around Piccadilly Circus: story missions, side jobs, police chases and a car radio. Triggers: gas and brake, left stick: steer and walk, B: handbrake, Y: get in and out of a car, A: talk and start missions, right stick: look around, right grip: next view, X: horn, hold X: phone, left grip: next radio station, hold the left grip: map (the left stick moves it, A drops a pin in the middle), right trigger on foot: punch, press the right stick: try a failed mission again, press the left stick: pause. In a street full of people it is far from smooth, even on an RTX 4090. The line of keys at the top of the game's screen is for the keyboard<br><br><a href="https://www.londonrush.online/"><img src="pictures/london-rush.jpg" width="600" alt="London Rush"></a>
- [RED SANDS](https://red-sands.vercel.app/?quality=medium): a western in an open desert: ride a horse, hunt with a rifle, visit the town and stay out of trouble with the law. You see your cowboy from behind. Left stick: walk and ride, left grip: run, spur the horse, or hold your breath while you aim, right stick: turn the camera, up and down to raise and lower it, left trigger: aim, right trigger: shoot, right grip: reload, A: get on and off the horse, skin an animal, take the pelt, B: crouch, X: hop, Y: menu. While you aim, a small white cross shows where the shot goes: where you look. If it stutters, open it with `?quality=low` at the end of the address; `high` looks best and is heavy. The quality buttons in the game's menu load the page again, and that ends VR<br><br><a href="https://red-sands.vercel.app/?quality=medium"><img src="pictures/red-sands.jpg" width="600" alt="RED SANDS"></a>
- [Skybreak](https://skybreak.online/) \*: walk, fly and fight on an alien planet. Push the right stick up to take off, then up and down to climb and sink. Heavy: it does not hold a smooth 72 frames a second everywhere yet<br><br><a href="https://skybreak.online/"><img src="pictures/skybreak.jpg" width="600" alt="Skybreak"></a>
- [Cinderglass](https://cinderglass-omega.vercel.app/) \*: fly over a city above the clouds as a caped sorcerer and break the anchors that hold it. Click the page once to start, then press **Enter VR**. Left stick: move, right stick: look, A and B: up and down, X: dash, right trigger: magic bolts, left trigger: beam, left grip: shield, right grip: dive kick, press the left stick: fly fast. The game shows its buttons in the pause menu, its Menu is Y<br><br><a href="https://cinderglass-omega.vercel.app/"><img src="pictures/cinderglass.jpg" width="600" alt="Cinderglass"></a>
- [Wildbrush](https://wildbrush.vercel.app/) \*: an open world that lost its colours: you bring them back with a giant brush and fight with it. You see your hero from behind. Choose **CLICK TO BEGIN**, then press **Enter VR**. Left stick: walk, right stick: turn, A: jump, B: sprint, X: strike, left trigger: lock on an enemy, hold the left grip: aim, right trigger: paint, right grip: next colour, Y: pause<br><br><a href="https://wildbrush.vercel.app/"><img src="pictures/wildbrush.jpg" width="600" alt="Wildbrush"></a>

</details>

<details>
<summary><b>Air and space combat (3)</b></summary>

- [SKYFLARE](https://skyflare-game.vercel.app/): jet combat over a coast. Left stick: steer, right trigger: guns, right grip: missile, A: drift, X: boost, left trigger: brake, left grip: special weapon, B: look back, Y: next target, press the left stick to pause<br><br><a href="https://skyflare-game.vercel.app/"><img src="pictures/skyflare.jpg" width="600" alt="SKYFLARE"></a>
- [Canyon Flight](https://canyon-flight-skyduel.netlify.app/) \*: duels of fighter jets between mountains. Choose **START DUEL**. Left stick: fly, right trigger: boost, left trigger: brake, A: pulse gun, B: missile, X: follow the other plane, left grip: roll, Y: pause<br><br><a href="https://canyon-flight-skyduel.netlify.app/"><img src="pictures/canyon-flight.jpg" width="600" alt="Canyon Flight"></a>
- [Squadron X](https://x.danielfarina.com/): space combat from inside the cockpit of a star fighter, with missions from asteroid fields to canyons. Left stick: steer, right stick: roll, and up / down for more or less throttle, right trigger: guns, right grip: torpedo, left trigger: boost, A: next target, B: shield, X: cockpit or view from behind, Y: pause. The game sometimes turns your view towards an enemy by itself: press the left grip once after the page has loaded to stop that. There is no crosshair in VR yet: aim by your own shots, they fly straight ahead<br><br><a href="https://x.danielfarina.com/"><img src="pictures/squadron-x.jpg" width="600" alt="Squadron X"></a>

</details>

<details>
<summary><b>Calm flying (7)</b></summary>

- [Glider](https://glider.game/): a calm flight on a paper plane over low-poly valleys, canyons and islands. Fly freely, through gates against the clock, or for points close to the ground. Hold the right trigger and let go to launch, then hold it to boost. Left stick: steer, B: pause and back, A: fly, fly again and resume, X in the pause: finish the flight, grips in the main menu: choose a world. Keep the game's loop-the-loop setting off: in VR the view would jump at the top of a loop<br><br><a href="https://glider.game/"><img src="pictures/glider.jpg" width="600" alt="Glider"></a>
- [Tailfin](https://github.com/felixpy/tailfin): fly over the real Earth, from the Alps to Manhattan, in a small plane, an airliner or on a dragon. It runs on your own PC, see [how to start it](#tailfin). Left stick: climb, dive and turn, right stick: look around, triggers: faster and slower, A: autopilot, B: the game's menu (places, planes, weather), Y: next view, the first one is the cockpit, X: view from outside, left grip: time of day, right grip: what the aircraft can do (drop cargo, launch the shuttle, breathe fire). It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu).<br><br><a href="https://github.com/felixpy/tailfin"><img src="pictures/tailfin.jpg" width="600" alt="Tailfin"></a>
- [LightCone](https://edge2.uk/lc): a forest lake with birds that lives by itself, day and night: watch it or fly over it. Left stick: fly, right stick: turn and change height, trigger: faster, A: fly by itself, B: follow a bird, X: view from the hill, Y: the site's panel<br><br><a href="https://edge2.uk/lc"><img src="pictures/lightcone.jpg" width="600" alt="LightCone"></a>
- [Tiny Skies](https://tinyskies.vercel.app/) \*: fly a toy plane around a tiny planet. The right stick goes up and down<br><br><a href="https://tinyskies.vercel.app/"><img src="pictures/tiny-skies.jpg" width="600" alt="Tiny Skies"></a>
- [Birds of Prey](https://birds.vinceroyer.ca/) \*: fly as an eagle over a river valley at sunset, seen from behind the bird. Left stick: steer, left trigger: focus, A: perch, B: sense what is around, X: camera, Y: pause and back<br><br><a href="https://birds.vinceroyer.ca/"><img src="pictures/birds-of-prey.jpg" width="600" alt="Birds of Prey"></a>
- [Freedom Fly](https://freedom-fly.online/) \*: fly a small plane over endless green mountains, with no goals. Choose **Take off**. Left stick: climb, dive and turn, right trigger: more throttle, left trigger: less, Y: pause. It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu)<br><br><a href="https://freedom-fly.online/"><img src="pictures/freedom-fly.jpg" width="600" alt="Freedom Fly"></a>
- [Paper Drift](https://playgama.ai/play/oosuzuhfynho3n) \*: fly a paper plane low over the water of a toy city at sunset, under bridges and through golden rings. The game is in a frame, so press **VR on this site and in the frame**, see [Games inside a frame](#games-inside-a-frame). Left stick: fly, either trigger: boost, Y: pause, and in the menus point and pull the trigger<br><br><a href="https://playgama.ai/play/oosuzuhfynho3n"><img src="pictures/paper-drift.jpg" width="600" alt="Paper Drift"></a>

</details>

<details>
<summary><b>The sea (3)</b></summary>

- [Abyssal Infinite](https://abyssal-infinite.wasd.fly/): an endless living sea. Swim as an eye in the water, or pick a creature from a crab to a whale and eat or be eaten. Left stick: swim, right stick: look around, A: up, B: down, left grip: faster (twice: a burst), right trigger: bite, right grip: gurgle or block, X: sonar range, Y: menu, press a stick: see your creature from nearer (left) or further away (right). It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu). Until you choose them in the game, tab2vr sets the resolution to 100% and turns the frame limit off; they stay so when you play without a headset<br><br><a href="https://abyssal-infinite.wasd.fly/"><img src="pictures/abyssal-infinite.jpg" width="600" alt="Abyssal Infinite"></a>
- [Pelagos](https://pelagos.wasd.fly/): an endless sea with islands. Sail a yacht, walk its deck, go ashore, ride a motorcycle, fly a seaplane. Left stick: throttle and helm, or walk, right stick: look around, A: take or leave the helm, sit down, get on, hold A: lie down, B: brake, or nose up in the seaplane, left grip: run, more speed, or nose down, right grip: horn, hold it: binoculars, left trigger: sails, hold it: autopilot of the motorcycle, right trigger: parachute, hold it: deck lights, X: lights, hold X: the next harbour or sight, Y: menu, press a stick: see your vessel from nearer (left) or further away (right), hold the right stick: range of the chart. It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu). Until you choose them in the game, tab2vr sets the resolution to 100% and turns the frame limit off; they stay so when you play without a headset<br><br><a href="https://pelagos.wasd.fly/"><img src="pictures/pelagos.jpg" width="600" alt="Pelagos"></a>
- [Slopwater](https://games.tslop.org/slopwater/) \*: a small submarine among glowing corals, giant rays and old gates in a dark sea. Left stick: move, right stick: turn, press the left stick: boost, B: look back, X: map, Y: menu, left grip with Y: lights<br><br><a href="https://games.tslop.org/slopwater/"><img src="pictures/slopwater.jpg" width="600" alt="Slopwater"></a>

</details>

<details>
<summary><b>Calm walks and rides (6)</b></summary>

- [Old London Bridge](https://old-london-bridge-1600.denis-shiryaev.chatgpt.site/): a walk across London Bridge as it was around 1600, with houses and shops on it. Left stick: walk, right stick: turn, trigger: run, A: walk by itself, B: a note about the place, X: view from above, Y: menu<br><br><a href="https://old-london-bridge-1600.denis-shiryaev.chatgpt.site/"><img src="pictures/old-london-bridge.jpg" width="600" alt="Old London Bridge"></a>
- [The Golden Line](https://starknightt.github.io/golden-line/): an endless steam train ride through the countryside, from golden hour into dusk. Right trigger: faster, left trigger: slower, A: driver's cab and back, B: window seat, X: view of the train, Y: beside the track, left grip: viaduct, right grip: tunnel. It draws with WebGPU and needs [a browser flag](#sites-that-draw-with-webgpu)<br><br><a href="https://starknightt.github.io/golden-line/"><img src="pictures/golden-line.jpg" width="600" alt="The Golden Line"></a>
- [What the water keeps](https://what-the-water-keeps.vercel.app/): a slow boat ride by lantern light. Left stick or triggers: steer and paddle, right stick: look around, B: pause and resume<br><br><a href="https://what-the-water-keeps.vercel.app/"><img src="pictures/what-the-water-keeps.jpg" width="600" alt="What the water keeps"></a>
- [Alexandria](https://sunfield.dev/alexandria) \*: a walk through the Library of Alexandria, by day or by night. Left stick: walk, right stick: turn, up and down: rise and sink, left grip: faster, Y: menu, right trigger: back to the walk<br><br><a href="https://sunfield.dev/alexandria"><img src="pictures/alexandria.jpg" width="600" alt="Alexandria"></a>
- [Echoes of Yonghe](https://owenli725.github.io/echoes-of-yonghe/) \*: a stroll through a Beijing temple garden in four seasons, with a cat, bells and small musical games. The buttons on the screen are in Chinese. Left stick: walk, right stick: turn, right trigger: pick what the right hand points at, B: through her eyes or from behind, A: the card of small games<br><br><a href="https://owenli725.github.io/echoes-of-yonghe/"><img src="pictures/echoes-of-yonghe.jpg" width="600" alt="Echoes of Yonghe"></a>
- [No Dry Exit](https://nodryexit.com/) \*: a first-person puzzle about finding a way through a huge, quiet flooded city. The first loading can take several minutes. Choose **Begin** and skip the intro, then press **Enter VR**. Left stick: walk, right stick: turn, right trigger: pull a lever or use what is in front of you, Y: pause; point at **Continue** and pull the trigger to go on<br><br><a href="https://nodryexit.com/"><img src="pictures/no-dry-exit.jpg" width="600" alt="No Dry Exit"></a>

</details>

<details>
<summary><b>Board games and pinball (2)</b></summary>

- [King's Gambit](https://medieval-3d-chess.rork.app/) \*: chess with medieval armies in a great hall, against the computer or for two. Choose **TAKE THE FIELD**. Point at a piece and pull the right trigger, then do the same with a square. Left stick: walk around the board, right stick: turn, up and down: rise and sink<br><br><a href="https://medieval-3d-chess.rork.app/"><img src="pictures/kings-gambit.jpg" width="600" alt="King's Gambit"></a>
- [Graveyard Pinball](https://graveyard-pinball.vercel.app/) \*: a pinball table set in a haunted graveyard, with the whole table in front of you. Press **Enter VR**, then A to start. Pull the left stick down and let go: launch the ball, left and right triggers: flippers, right grip: shake the table, Y: settings<br><br><a href="https://graveyard-pinball.vercel.app/"><img src="pictures/graveyard-pinball.jpg" width="600" alt="Graveyard Pinball"></a>

</details>

<details>
<summary><b>Horror (2)</b></summary>

- [Still Here](https://scare-test.vercel.app/) \*: a ghost story in a dark house, about ten minutes<br><br><a href="https://scare-test.vercel.app/"><img src="pictures/still-here.jpg" width="600" alt="Still Here"></a>
- [Shadewick](https://play.shadewick.com/) \*: alone in a dark forest at night. Start the game first, then press **Enter VR**. Left stick: walk, right stick: turn, Y: pause; point at **Resume** and pull the trigger to go on. It is very dark, the game makes it so<br><br><a href="https://play.shadewick.com/"><img src="pictures/shadewick.jpg" width="600" alt="Shadewick"></a>

</details>

24 of them have their own settings built in. The other 46 are marked with \*: tab2vr works out by itself how to show and control these. They were played through their first minutes with controllers only, with an emulated headset. Their buttons are in [Games that are not on the list](#games-that-are-not-on-the-list).

The pictures were not taken in VR. They belong to the authors of the sites: some are their own promotional pictures, the others are screenshots. The pictures of [Tailfin](https://github.com/felixpy/tailfin) (© Felix Yang) and [The Golden Line](https://github.com/StarKnightt/golden-line) (© Prasenjit (StarKnightt)) come from their repositories, under the MIT license. If you are an author and want a picture changed or removed, open an [issue](https://github.com/neokrasav4ik/tab2vr/issues).

Many other three.js games work too, also with the controllers: see [Games that are not on the list](#games-that-are-not-on-the-list). Sites that draw with WebGPU need three.js r185 or newer, or no three.js at all, and [a browser flag](#sites-that-draw-with-webgpu).

## Before you start

**This is a beta.** Many games already play well, but expect bugs, and some games do not work yet: see [Known problems](#known-problems). tab2vr is only for sites made with three.js or WebGPU. Unity, Babylon.js and PlayCanvas games do not work.

**You need:** a Windows PC, Chrome or Edge, and a headset connected to the PC. So far it has been tried in a Quest over Virtual Desktop with an RTX 4090. Reports about other headsets and cards are very welcome.

## Install

1. Open [Releases](https://github.com/neokrasav4ik/tab2vr/releases) and download `tab2vr-extension.zip` from the newest one (under **Assets**).
2. Unpack it into a folder that you will keep. If you delete the folder, the extension stops working.
3. Open `chrome://extensions` (in Edge: `edge://extensions`) and turn on **Developer mode**.
4. Press **Load unpacked** and pick the folder.

**To update:** replace the files in the same folder, then press the reload arrow on the tab2vr card in `chrome://extensions`.

## Use

1. Connect the headset to the PC (Virtual Desktop, Link, SteamVR).
2. Open a site, click the tab2vr icon and press **VR on this site**. The page reloads.
3. Start the game and press **Enter VR** at the top of the page. If the game is in a frame of the page, see [Games inside a frame](#games-inside-a-frame).

| Action | Keyboard | Controllers |
|---|---|---|
| Enter VR | Alt+V | aim at **Enter VR** on the PC desktop shown in the headset |
| Exit VR, or stop entering it | Alt+X | hold Y for 1.5 s, or **Exit VR** in the settings |
| Recenter | Alt+R | hold the left stick for 0.8 s |
| Settings | Alt+S | hold the right stick for 0.8 s; B closes them |
| Press things on the screen | mouse | aim the ray, pull the trigger |
| Move a slider | mouse | drag it with the trigger, or tilt a stick left / right for small steps |
| Move the view | Alt+I / K forward, back; Alt+O / L up, down (with Shift: bigger steps); Alt+0 reset | settings: View forward, View up, Reset view |
| Make the world look bigger or smaller | | settings: **World scale** (also changes the distance between the eyes) |
| View from behind | Alt+C | settings |
| Page menus in VR | Alt+M | settings |
| Size of the menus in VR | | settings: **Menu size**, **Settings size**, **Menu distance** |
| HUD during play | Alt+U | settings |
| Use any part of the page | mouse | settings: **Point at the page**, then trigger: click, stick: scroll, B: back to the game |
| Hide the panel | Alt+H | point at the panel, then × under it. To bring it back: hold the right stick, or click the tab2vr icon and press **Show the panel** |

During play the controllers act as a standard gamepad. For some games that only know the keyboard, the controllers press keys instead: the sticks walk and turn, the buttons do what the game's keys do. In shooters that need a mouse, the right controller aims. Where a game's hints name a key, the screen in VR names the button of the controller: `A` instead of `E`, `Right trigger` instead of `LMB`. The page's menus appear on a screen in front of you: press things on it with a controller or with the mouse.
Settings are remembered for each site. **Auto sharpness** makes the picture as sharp and smooth as your graphics card can do in time, even where the page itself draws less; in the first seconds in VR you can see it getting clearer. If the picture stutters all the same, lower **Resolution** (then press **Restart VR**, if the panel asks for it) or make shadows cheaper. If the picture is dark and harsh compared with the page, try **Film colours**. In shooters where your right hand aims, **Steady aim** leaves out its trembling: more is calmer but slower. If the hands and the weapon look too large, make **Weapon size** smaller. If something goes wrong, press **Copy diagnostics** and attach the text to an [issue](https://github.com/neokrasav4ik/tab2vr/issues).

## Try these first

They need no browser flag:

- [Ridgeline](https://ridgeline-mtb.vercel.app/): mountain biking down rocky trails
- [Glider](https://glider.game/): a calm flight on a paper plane
- [Golden Hour Skatepark](https://starknightt.github.io/skate-park/): skateboarding by the sea at sunset
- [Hollow Wake](https://hollow-wake.tokengremlin.chatgpt.site/): a fight through a dark spaceship, you aim with your hand

## Games that are not on the list

tab2vr works out by itself how such a game is played: with a gamepad, or with keys and the mouse. If the game knows a gamepad, the controllers are one. If not, they press the game's keys:

| Controller | On foot | In a car | In the air |
|---|---|---|---|
| Left stick | walk | steer | steer |
| Right stick | turn | look around, if the game can | turn or roll |
| Right trigger | shoot | gas | shoot |
| Left trigger | aim | brake and reverse | faster |
| Right grip | reload | handbrake or jump | second weapon |
| Left grip | run | boost | slower |
| A | use | use | next target |
| B | crouch | next view | shield |
| X | jump | horn; hold: back on the road | next view |
| Y | pause | pause | pause |

- In first-person games the right hand aims, and also in many games that show the hero from behind: there you stand still behind him, and pulling the right stick back turns you about.
- If the hero can fly, push the right stick up to take off, then up and down to climb and sink.
- In games that follow the mouse cursor, the right controller leads the cursor and the right trigger clicks.
- If nothing in a game can walk, as on a chess board, the left stick moves you where you look, and the right stick turns you and lifts you up or down. Hold the left stick to go back to the start.
- There is no keyboard in VR. In a field that asks for your name the trigger types "Player", and the next pull is Enter.
- To see what each button does, hold the right stick: while the settings are open, a picture above each controller names its buttons and sticks, and it goes when you close them (B). To see the pictures during play, too, switch on **Button hints** there: they come briefly when the game begins or a button changes, and whenever you look at a controller. They are off by default. In some games not every button has its name there yet.
- What has no button of its own is on a ring: press the right stick, tilt it to choose, and let go.
- If the game says somewhere on its page what its keys do, the buttons follow that, and its hints in VR name the buttons of the controller. Then a button may do something else than in the table.
- The first seconds of play tell tab2vr more: whether you walk, drive or fly. The controls may change once while it finds out.
- With a gamepad, Y is the pause, because some games start the race again with it. If the game knows no pause button on a gamepad, Y presses its pause key. A few games use that gamepad button for something else, then Y does that. The game's own Y is the left grip together with Y.
- Maps, speedometers and ammo counters that a game draws on a canvas of its own are on the screen in VR too, larger if they are small. If a gauge is missing, please open an [issue](https://github.com/neokrasav4ik/tab2vr/issues).

## Games inside a frame

Some sites, such as itch.io and Claude artifacts, show the game in a frame that comes from another address. The browser gives tab2vr access to each address separately, so it asks once more:

1. Open the page and start the game there (on itch.io: **Run game**).
2. Click the tab2vr icon. Below **VR on this site** there is a second button for the frame: **VR on this site and in the frame**, or **VR in the frame** if the site is on already. Press it and allow the access. The page reloads.
3. Start the game again. The panel with **Enter VR** is now at the top of the frame, not of the page.

If the page does not allow VR in its frame, the second button is **Open the frame in its own tab**. Not every game works in a tab of its own.

The second button also appears when the large frame is something else, such as a video. If the game is not in a frame, just press **VR on this site**.

## Sites that draw with WebGPU

Chrome and Edge on Windows can show WebGPU in a headset, but this is experimental and turned off. If the panel says that WebGPU in VR is off in this browser, turn it on:

1. Open `chrome://flags/#webxr-webgpu-binding` (in Edge: `edge://flags/#webxr-webgpu-binding`).
2. Set **WebXR/WebGPU Binding** to **Enabled**.
3. Press **Relaunch**: all browser windows close and open again.
4. Connect the headset first, then open the site: a page that was opened without the headset has to be reloaded.

To check: open the site and press **Copy diagnostics**. The text must have `"api": "WebGPU"` and `"xrGpuBinding": true`; in VR also `"webGpuSession": true`.

If `xrGpuBinding` is `false`, the flag is not on: look at it again and restart the browser. If VR still does not start, make sure that `chrome://flags/#webxr-projection-layers` is not set to **Disabled**.

To undo: set the same flag back to **Default** and press **Relaunch**. Sites that draw with WebGL do not need the flag.

What to expect in VR for now: on three.js sites that are not on the list above, tab2vr looks at how the page draws and tries to show its whole picture, with its own effects (glow, haze, colours). If that does not work, it goes back to the simple picture by itself: the world without the effects. You can also choose: settings, **Full picture**. It is remembered for the site, and used the next time you enter VR. Games that draw with WebGPU themselves, without three.js, keep their effects, but settings that need three.js (shadows, draw distance and the like) are not there. On all of these sites **Film colours**, **WebXR Layers** and **MSAA 4×** are not in the settings, because they are for WebGL only.

## Tailfin

Tailfin has no website to play on: the game runs on your PC and opens in the browser. Maps come from the internet.

1. Download `Tailfin-Windows-x64.exe` from [its releases](https://github.com/felixpy/tailfin/releases/latest) and start it. The file is not signed, so Windows may warn about it. The game opens in a window of its own.
2. Leave that window open, and open `http://127.0.0.1:37269` in a usual tab of the same browser. Click the tab2vr icon there and press **VR on this site**. This is needed only once.
3. Close the game's own window and play in the tab. The game stops by itself when its last tab is closed.

## White picture or crashes

The sign: the page turns white, the picture freezes, or the panel says that the graphics card has stopped working or that the PC has run out of memory. Big games may do this even without VR. Often the cause is not the graphics card but the memory of the PC: Windows needs a paging file, even with 16 GB of memory or more, and sometimes it is turned off.

1. Press **Win+R**, type `SystemPropertiesAdvanced` and press Enter.
2. Under **Performance** press **Settings**, then open **Advanced** and press **Change** under **Virtual memory**.
3. Tick **Automatically manage paging file size for all drives**, press **OK** everywhere and restart the PC.

If it is already ticked, close other programs and browser tabs, and leave some free space on the system drive. After such a crash restart the browser before the next try.

## Stuck at about 65 fps on Windows 11?

The sign: the first seconds in VR are smooth, then the frame rate stays near 65 fps whatever the graphics settings are, even on simple sites. The cause is the Windows system timer falling back to 15.6 ms steps, not the graphics card.

1. Once: open **Command Prompt as administrator**, run this and restart the PC.
   ```
   reg add "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v GlobalTimerResolutionRequests /t REG_DWORD /d 1 /f
   ```
2. Before playing: open **PowerShell** (no administrator needed), run this and keep the window open. `0` means it worked.
   ```powershell
   $t = Add-Type -Name T -PassThru -MemberDefinition '[DllImport("winmm.dll")] public static extern uint timeBeginPeriod(uint p);'; $t::timeBeginPeriod(1); Read-Host 'Keep this window open while playing'
   ```

The first command changes a system-wide Windows setting: programs that ask for a fast timer get it for the whole PC, which can use a little more power. To undo it, run this as administrator and restart:
```
reg delete "HKLM\SYSTEM\CurrentControlSet\Control\Session Manager\kernel" /v GlobalTimerResolutionRequests /f
```

## Known problems

- To enter VR, you have to aim at **Enter VR** on the PC desktop shown in the headset. The browser requires a click on the page.
- Not every game runs smoothly, even on an RTX 4090. Skybreak drops some frames. In London Rush a street full of people runs at less than 40 frames a second. Bike NYC draws only about 30 new pictures of the street a second, on a flat screen too. In other games that stutter, try a lower **Resolution** in the settings.
- In games that are not on the list, some buttons may do the wrong thing, and there is no screen to change them yet.
- Enter VR when the game has loaded. While some games load, the headset shows only black, without the loading bar.
- In some shooters the weapon in your hand is not visible in VR, though it shoots.
- In some games parts of the HUD, pictures in menus or the glow around lights are missing, or hints still name keyboard keys.
- WebGPU games need [a browser flag](#sites-that-draw-with-webgpu).
- Problems of single games are in the notes of each [release](https://github.com/neokrasav4ik/tab2vr/releases).

## Report a problem

1. Right after the problem, point at the tab2vr panel at the top of the page and press **Copy diagnostics** under it. If the panel is hidden, click the tab2vr icon and press **Show the panel**.
2. Open an [issue](https://github.com/neokrasav4ik/tab2vr/issues/new/choose), paste the text and say which game it was and what you saw.

tab2vr sends nothing by itself. The text contains the address of the page (without anything after `?`), your browser, graphics card, controllers, settings, frame times and a log, which may include error messages of the page. Look through it before you post it: issues are public.

## Build

```
npm ci
npm run build      # dist/extension, dist/tab2vr.user.js
npm run check      # types and unit tests
npx playwright install chromium
npm run e2e        # browser tests with an emulated headset
```

## License

AGPL-3.0

## Support

If tab2vr was useful, a few satoshi go here:

```
bc1qppqdavfnkffmdrsq9nypsa2w57jmmeeurv7xew
```
