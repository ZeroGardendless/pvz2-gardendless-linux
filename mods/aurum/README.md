# Aurum 0.8.1-alpha

Aurum is an optional performance pack for Gardendless. This build was checked
against Gardendless 0.16.44 and the maintained GP-Next 1.6.4 APIs.

Install the ZIP through the launcher's mod installer or GP-Next, replacing your
previous Aurum version. Keep its existing enable/disable selection. Restart the
game after installation or changing options marked Next Launch.

## Changes

- Kept a bounded pool of reusable nodes instead of destroying the entire pool
  when its 101st node was returned. The default stays at 100 nodes per type.
- Removed temporary swap arrays from shuffling while preserving the original
  random draws, result order and independent returned list.
- Extended early collision rejection to separated rotated bounds. Overlapping
  ordinary aligned rectangles now use a guarded contact fast path. Boundaries,
  rotations, degenerate shapes and custom point tests retain native checks.
- Reused draw-culling scratch buffers without caching animation poses.
- Added Zero's original Au logo as the native pack thumbnail.
- Added compatibility guards and diagnostics for the new optimizations.

Existing draw culling, selective skeletal batching, short startup fade and
opt-in diagnostic tools remain available. Native object/shader caches remain
in charge. Animation frames, effects, damage, spawning and audio timing are not
reduced to obtain a better performance number.

## Settings

Keep Reusable Nodes Warm is enabled by default. Experimental Shuffle
Optimization is disabled by default: its benefit varied after runtime warm-up.
Reusable Nodes Per Type defaults to 100 and can be set from 32 to 256. Raising
it can trade additional retained memory for reuse. Scene clearing still clears
the native pools. Custom pool handlers keep their original path.

Memory Snapshot in Aurum's Diagnostics includes active status, retained returns,
overflow destructions and shuffle counts. Unsupported or already-modified
methods are left unchanged and reported in the logs.

## Verification limits

The new code passed native-function comparisons, actual Cocos NodePool checks,
and GP-Next hook lifecycle checks, including 1,000,144 native collision cases.
Isolated Linux WebKit CPU measurements found modest improvements in aligned
collision workloads, with no consistent steady-state shuffle benefit. These
are helper benchmarks, not FPS multipliers. Grid-query rewrites measured slower
and are not shipped.
Real gameplay FPS, graphics-driver behavior and interactions with arbitrary
third-party mods still require gameplay measurements.

See NOTICE.md for the performance-mod acknowledgement.
