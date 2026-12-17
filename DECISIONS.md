# STICK — Architecture & Design Decisions

1. **WebGL / Three.js + React Runtime Delivery**: Built directly as a playable 60fps 3D Three.js + TypeScript + React application so every system runs live in the browser with zero external asset 404s.
2. **Zero-GC Simulation Loop**: All Three.js render-loop matrix/vector helpers and instanced particle pools are pre-allocated outside `step()`. Software WebGL (`SwiftShader`/`llvmpipe`) is probed via `WEBGL_debug_renderer_info` and paced with `afterDraw` without altering scene contents.
3. **100% Procedural Assets**: All pitch markings (14.63m D-circle, 5m dashed arc, 23m lines, 6.4m penalty spots), LED boards, club SVG crests, articulated player rigs, and Web Audio SFX are generated in code.
4. **Clean Service Boundaries**: Online PvP matchmaking, cloud save sync, and season pass premium track use clean interface stubs backed by `localStorage` persistence so offline play works out of the box with zero pay-to-win mechanics.
