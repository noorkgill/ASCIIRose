## ASCII Animation of a Dark Red Rose

A rose that blooms in your browser, made entirely out of keyboard characters. It's very dark burgundy, so turn your brightness up.

Download rose.html and double-click it.

R replays it, + and - change the brightness, drag to spin it, scroll to zoom in.

There's a real 3D rose underneath but you never see it. Every frame gets chopped into a grid, and each square gets whichever of the 95 ASCII characters looks most like what's there.

If you want to mess with the code you need Node 18 or newer: npm start

Petals are in src/rose.js, colors are in src/ascii.jsx, timing is in src/tl.js.
