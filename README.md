# Tiny Robot Coffee Buddy

A make.fun art jam entry: a program that draws one square picture of the
cutest tiny robot buddy holding a cup of coffee — procedurally, in code.

## What it draws

A tiny mint robot with big sparkling eyes, happy brows, a wide smile and rosy
cheeks, sitting at a wooden table and hugging a big coral mug of coffee with
both hands. The mug has a latte heart on top, three wavy steam ribbons, a
little heart floating up in the steam, and a saucer underneath. Warm cream
background, soft sun glow, faint floating hearts, and two coffee beans on the
table. Clean sticker-book outlines throughout so it reads as a game icon at
small size.

## Run it

Requires Node 22+ (the grader runs Node 22.23.4). Pure stdlib only — no
dependencies, no network, no assets.

```sh
node main.ts
```

It writes `/output/entry.png` (1024×1024, well under 1 MiB). The output is
fully deterministic: the same bytes on every run.

## How it works

`main.ts` contains a small software rasterizer (rounded rects, circles,
ellipses, polygons, thick lines, arc strokes, alpha blending) and a
hand-rolled PNG writer (zlib deflate + manual PNG chunks with CRC32). The
scene is drawn shape by shape: background gradient and glow, wooden table,
then the robot (antenna, ear muffs, head, face, body, arms, feet), then the
coffee cup, steam and beans.
