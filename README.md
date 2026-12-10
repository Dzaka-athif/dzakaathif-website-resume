# dzakaathif.com

My resume site: a one-room pixel-art diorama. Click the desk, bookshelf, bed or radio to read about my work, side projects, me, and how to reach me. Everything is also on the plain page for anyone who'd rather scroll.

- **Stack:** Next.js (App Router), Tailwind CSS, three.js
- **Look:** the room is rendered at low resolution with normal/depth edge outlines and an ordered (Bayer) dither so it reads as pixel art
- **Furniture:** [Kenney Furniture Kit](https://kenney.nl/assets/furniture-kit) (CC0), see `public/models/KENNEY-LICENSE.txt`
- **Walker animation:** Quaternius [Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) and [Universal Animation Library 2](https://quaternius.com/packs/universalanimationlibrary2.html) (both CC0), see `public/motion/QUATERNIUS-LICENSE.txt`. The clips are retargeted onto the voxel walker by `node scripts/bake-motion.mjs <AnimationLibrary_Godot_Standard.glb> <UAL2_Standard.glb>`, which writes `public/motion/walker.json`

## Editing content

All text lives in [`src/content.ts`](src/content.ts). Anything starting with `TODO` is a placeholder.

The room layout (what goes where) is the `furniture` list at the top of [`src/components/room/RoomScene.ts`](src/components/room/RoomScene.ts).

## Running locally

```bash
npm install
npm run dev
```
