# Bubu & Dudu

A small two-player 3D world for two phones. Bubu is the brown bear, Dudu is the white one.
Walk around a living room, a little gallery and a garden, and talk to each other when you are close.

No install, no accounts, no build step, no backend, no keys.

## Play

1. Open the page and tap **Start a room**. You are Bubu.
2. Tap the room pill to copy the link, and send it to your person.
3. They open it and they are Dudu, in the same room.

Both phones need to be online at the same time. Two players only. Reloading starts a fresh room.

## What is in it

- **The bears.** Built from spheres and cylinders in code. Round body, big round ears, small dark eyes, soft muzzle, short legs. They bob when idle, waddle when they walk, blink, and turn to face the way they are going.
- **Three connected places.** Living room, gallery through the door at the back, garden through the door on the right. Walk through the openings.
- **Paintings.** Four of them in the gallery. Walk up close and a caption appears with the title and a line about it.
- **Proximity voice.** Real WebRTC audio. The other person is at full volume within 3 m, fades out smoothly and is silent by 15 m, and drops to almost nothing when a wall is between you. The gain is a smoothstep curve applied every frame through a Web Audio gain node with a short ramp, so crossing a room does not click.
- **Mic state.** The button top right mutes you. The meter on the right shows how loud the other person is right now, in dB, plus the current gain value.
- **Text chat.** Bottom right. Messages also pop up as speech bubbles over the bear.
- **No mic?** The game still runs. You get a clear message, the meter says voice off, and text chat works.

## Controls

- Phone: thumb joystick bottom left to walk, drag anywhere else to look.
- Laptop: WASD or arrow keys to walk, drag with the mouse to look.

## Running it locally

It is a static site, so any static server works:

    python3 -m http.server 8000

Then open http://localhost:8000. Opening `index.html` from the file system will not work,
because ES modules and getUserMedia need http or https.

## Deploying

Push `index.html`, `game.js`, `README.md` and `.nojekyll` to a repo and turn on GitHub Pages
from the root of `main`. Nothing else is needed.

## How it is put together

- `index.html` has the join screen, the HUD, the joystick, the chat and the CSS.
- `game.js` has the world, the bears, the camera, movement, the network and the voice.
- three.js comes from a CDN through an import map.
- PeerJS over the free public broker carries the peer connection and the data channel.
- `window.GAME` is a small debug surface used to test it: move the bears, read the gain.

## Known limits

- Two players only, and the room lives in the host's browser, so if the host leaves the room is gone.
- The free PeerJS broker is shared. It is usually fine, but it can be slow to connect.
- No accounts, no saved positions, no way to rejoin the same room after a reload.
