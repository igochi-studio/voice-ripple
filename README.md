# voice ripple

Press and hold, talk, and your app turns to liquid pearl.

![Two iPhones with the same chat, one on cement and one on white, both rippling into pearl while they listen](docs/iphone.jpg)

<sub>Shown in our playground. The package is the ripple itself; the phones and backgrounds are not part of it.</sub>

A small package for chats, notes and any web page. Point it at an element you already have: the real messages bend under the finger, every syllable sends a ring, and letting go hands you the recording.

[Try it](https://www.igochi.studio/component001) · [See everything behind it](https://www.igochi.studio/component001-map)

## Add it

```sh
npm install github:igochi-studio/voice-ripple
```

```js
import { voiceRipple } from "voice-ripple";

const ripple = voiceRipple(document.querySelector("#chat"), {
  onnote: ({ blob, seconds }) => sendVoiceNote(blob, seconds),
});

micButton.onclick = () => ripple.listen(); // asks for the microphone
```

Now press and hold the chat. Scrolling, links, buttons and text fields keep working as before.

### From your own record button

```js
const ripple = voiceRipple(chat, { hold: false });

record.onpointerdown = () => ripple.press();
record.onpointerup = () => ripple.release();
```

If your app already records, leave our microphone off and pass the level, from 0 to 1: `voice: () => myRecorder.level`.

### In React

```jsx
function Chat({ children, onNote }) {
  const box = useRef(null);
  useEffect(() => {
    const ripple = voiceRipple(box.current, { onnote: onNote });
    return () => ripple?.destroy();
  }, []);
  return <div ref={box}>{children}</div>;
}
```

## Remix it

Change one thing and it becomes yours.

**The pearl.** `palette` is `"pearl"`, `"rose"` or `"ink"`. For your own, add four close colours:

```js
import { PALETTES } from "voice-ripple";
PALETTES.moss = [[0.9, 0.93, 0.82], [0.78, 0.86, 0.76], [0.88, 0.88, 0.8], [0.74, 0.84, 0.82]];
ripple.set({ palette: "moss" });
```

**The wave.** Changes show from the next press.

```js
ripple.set({ params: { bend: 24, wave: 200 } });
```

| | starts at | what it does |
|---|---|---|
| `bend` | 10 | how far a crest moves the picture, in points. Quiet by default; 34 is dramatic |
| `wave` | 132 | the distance between crests |
| `speed` | 430 | how fast a ring travels |
| `fade` | 0.7 | how soon it dies away |
| `light` | 0.18 | how strongly the crests catch the light |
| `glowR` | 100 | how far the pearl reaches |
| `glowVoice` | 40 | how much further a loud voice throws it |

**The sound.** `sound: false` for silence, or your own files by name: `sound: { press: "/tap.wav", release: "/up.wav" }`. The names are in `src/sounds.js`.

If you make one, we'd love to see it.

## How it works

As the finger lands, your element is drawn once into a picture, and one WebGL 2 shader bends that picture on a canvas laid over it. Your own elements are never moved or restyled mid-wave, and the canvas fades away when the wave is over. If something changes meanwhile, such as the note you just sent, the picture is taken again.

The wave itself is in `src/ripple.js`, as a function of time with no clock and no DOM. You can use it in your own renderer or draw a film with it frame by frame.

## Good to know

- Nothing is stored or sent. The recording goes to `onnote` and nowhere else.
- The microphone needs https or localhost, and `blob` is `null` while it is off.
- Pictures from other sites only appear in the wave if those sites allow it (CORS).
- `[data-no-ripple]` on anything inside keeps it out of press and hold.
- On touch screens, press and hold replaces text selection inside the element.
- With Reduce Motion on, the picture bends a quarter as far.
- Without WebGL 2 `voiceRipple` returns `null`, and your app carries on without it.
- Call `ripple.destroy()` when the element goes away.
- A `<canvas>` with `picture: image` works too, for a poster or a still.

## Try the demo

```sh
npm install
npm start
```

## Credits

Inside the package:

- [SnapDOM](https://github.com/zumerlab/snapdom) by ZumerLab, MIT, draws the element.
- The sounds are made from [Tonette](https://github.com/maybepratikk/tonette) by Pratik, MIT.
- The noise in the pearl uses [Hash without Sine](https://www.shadertoy.com/view/4djSRW) by Dave Hoskins, MIT.

What we learned from: the [component 001 map](https://www.igochi.studio/component001-map) gathers the people, films and projects we studied while making this, each linked to its source.

MIT, [igochi studio](https://www.igochi.studio).
