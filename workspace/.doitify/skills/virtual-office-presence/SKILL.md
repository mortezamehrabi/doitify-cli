---
name: virtual-office-presence
description: Use only verified Doitify Office integration and distinguish actual presence from an MCP connection.
---

## Purpose
Display truthful agent activity through the existing Office infrastructure.

## Trigger
Starting/changing/ending activity when supported Office capabilities exist.

## Inputs
Live capability evidence, authenticated agent session, allowed Office/room.

## Steps
1. Discover actual Office tools and supported actor/session contracts.
2. Distinguish inbound agent identity from an outbound MCP-server resource.
3. If unsupported, mark integration unavailable and continue independent work.
4. If existing tools genuinely support the action and the mission permits it,
   use their existing account/session contract. Do not add a heartbeat service.
5. End only presence owned by the current session; expiry is server-controlled.

## Allowed tools
Only discovered Office tools with verified contracts. Meeting-room or user
presence tools are not substitutes for agent Office presence.

## Output
Verified presence/session refs or explicit unsupported/offline state.

## Failure and recovery
No heartbeat/Redis or a stale session means unknown/offline, not assumed online.
Do not create another Presence Store or pretend to be a human seat.

## Safety
Never fabricate support or expose private task titles
in public activity text or claim work simply because a connection is configured.
