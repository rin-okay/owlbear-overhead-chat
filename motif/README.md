# Motif v0.5.7

**Settings** shows the version Motif is running. Opening Settings checks the published release and shows **Update available** when a newer version exists.

Fallback and forced playback stay in room metadata to continue across maps. Other active cues use the current scene’s metadata. Motif retains their playback state for late joiners and refreshes and rebuilds scene cues when a map is opened again. If a scene queue reaches its size limit, ongoing music and continuous cues take priority over short effects. Delayed cues are discarded when the scene changes. Streams that fail locally show their status in **Active**.

Fallback and Force play music go to everyone in the room. For sound effects, scene automations, and token-targeted sounds, assign an Overhead Chat avatar and use **Enable audio** on that token. Changing or removing your avatar updates token-specific playback immediately.
Under **GM volume → Sound effects**, set the effects mix and positional defaults for player actions. Cast sounds originate at the caster, direct hit sounds at the target, and area sounds at the impact center. New rooms use a 12-square range, full volume within one square, 50% falloff strength, and 65% volume loss per wall. Soundproof walls block action sounds completely. Use the player’s directional audio setting to turn off stereo directionality while keeping distance and wall attenuation.


[Install in Owlbear Rodeo](https://rin-okay.github.io/owlbear-overhead-chat/motif/manifest.json).

This extension is adapted from [Embers by Armindo Flores](https://github.com/ArmindoFlores/embers/tree/842d674946a4e031013ce12d0a5502b0e78bd407) with permission. The source archive beside this README includes the adapted Embers source, the original sample audio, and the npm lockfile. Build it with Node 22, `npm ci`, and `npm run build`. Output goes to `dist`.

## Play and manage sounds

Open Motif and choose a cue in the library. Use **Play selected sound**, or press **Enter** with the Motif tool active. Music can play alongside effects. Manual sound effects go to all audio-enabled tokens in the scene. A manually played music cue becomes the room’s fallback for all users. Triggered music can take over for its listeners while the fallback keeps playing muted. It becomes audible again at its current position when the listener has no active music override. Right-click **Play selected sound** and choose **Force play** to override other music, including new automation cues, until the forced track stops. Sound effects continue to play. The GM can right-click the play button and choose **Play for** to send a cue only to the checked audio-enabled tokens.

The library is grouped into Sound effects and Music folders. Search matches track names, tags, and folders. The playback button stays in the footer. The GM can add music or effects under Custom using a public HTTPS media URL and set the folder, comma-separated tags, and optional duration. Motif reads duration from direct audio when it is available. Suno tracks can use a manually entered duration. Dropbox share links are normalized automatically. Audio needs to be directly playable by the browser. Motif prefetches the examples and prefetches a cue when selected, following Embers’ browser-cache approach. Sources that can’t be prefetched can stream directly.

Paste a Suno embed or full song URL into Custom to share a Suno track in Active. Select and play the cue to open Suno’s player. Other listeners can open it from Active and press play. Use Minimize to keep the Suno player in a small bar at the bottom left, then Expand to restore its controls. The embedded player has its own clock and controls. Use a publicly hosted audio file for synchronized playback, Motif volume, looping, and trimming.

Use Active to pause, resume, hide and mute, change volume, set clip points or looping, or stop a sound. Settings has personal music and effect volumes, plus the GM switch for player casting in the active scene. v0.2 starts a fresh custom library.

The GM can set room-wide Music and Effects levels in **Active → GM volume** or **Settings → GM volume**. Each listener’s **Settings → Your mix** sliders scale those levels. A room level of 60% with a personal level of 50% plays at 30% of the track’s own volume. Changes apply to active Motif audio as soon as they are saved. **Settings → Your mix → Disable directional audio** turns off token-facing panning and rear muffling for your player in the current browser. Distance and wall attenuation still apply.

After a refresh, Motif resumes room audio at the shared playback position. If the browser blocks autoplay, open Motif and click **Resume audio**.

In **Settings → Configuration backup**, the GM can export or import the custom sound library, personal mix and directional-audio preference, GM volume and positional sound settings, and the current scene’s trigger lines, regions, markers, drawn soundproof walls, automation rules, player-casting setting, and token listeners. Imports merge by ID. Listener assignments match by token ID or an exact, unique name. Older backups restore the audio settings they contain. Backups store audio URLs and settings. Active playback is session state.

## Map triggers

Right-click a character token and choose **Enable audio**. The GM can review or change its listener in **Auto → Audio-enabled tokens**. If several tokens are assigned to the same Owlbear user, that client hears their combined cues with one playback per active entry.

Press **Shift+M** and choose **Trigger definition (line)** or **Trigger definition (region)**. Place two endpoints for a line, or click the vertices of a polygon. Press **Enter** or click **Finish drawing**, then name it. In **Auto → Add new**, select the trigger and a direct audio cue. Choose the start and stop conditions, looping, the map ripple, the audience, and any sound types or tags to mute for that audience while the cue is active. **Volume threshold** sets the cue level required to mute them. Motif uses the clip volume after distance and wall attenuation, before the GM and listener mix. Matching sounds can be muted regardless of start order. If overlapping rules would mute one another, Motif keeps the cue with the higher effective level audible, using the saved rule IDs to break ties. Sounds return when the listener drops below the threshold. **Save rule** applies your edits and keeps the editor open. Use **Close** when you are finished.

Right-click a rule in **Auto** to **Disable**, **Enable**, or **Duplicate** it. Disabling stops playback from that rule and keeps its settings. A duplicate keeps the original’s settings and enabled state, with a fresh playback clock for **Always on**.

Under **Shift+M → Define proximity trigger object**, click a token or map object and name the trigger. In **Triggers**, add a rule for the object, then set that rule’s radius and whether it can trigger through walls. Several rules can share one object and use different distances. Movement by either the source or an audio-enabled listener can fire **Enter** or **Exit**. The source itself does not count as a listener for its own trigger. Optional wall blocking treats an obstructed listener as outside the radius. **Loop every** uses the same interval behavior as drawn regions. Choose **Play ripple at source** to show the cue’s starting ripple on the object.

Enable **Always on** in a proximity trigger rule to keep a shared playback clock while nobody is in range. Listeners enter at the current point in the loop or **Loop every** schedule. The clock is saved with the rule, so refreshes and backups preserve its timing.


Use **Shift+M → Create proximity marker** to place and name a fixed point on the map. Choose that marker as a rule trigger or as the source for **Proximity volume**. Marker overlays appear only to the GM while using the trigger drawing or placement tools. The point is saved with the scene’s trigger definitions.


Choose **Shift+M → Edit**, click a drawing, then drag one of its handles. Regions have a handle on each corner, lines have a handle at each endpoint, and proximity markers have a single handle. Release to save the new geometry. Attached proximity sources follow their Owlbear objects.

Choose **Shift+M → Soundproof walls** to draw an audio barrier. Place both endpoints and choose **Finish drawing**, then name the wall. On existing Smoke & Spectre walls, right-click and choose **Make soundproof** or **Remove soundproofing**. The toggle stays on the wall item. Opening a soundproofed Smoke door lets sound pass. Both kinds of soundproof walls silence positioned audio across them even at 100% **Volume through walls**. They need both a source and a listening token position.

Enable **Proximity volume** in a trigger rule and select a designated proximity trigger object as its audio source. The source can move. Set the distances in grid squares. The cue stays at max volume through **Min distance**, then falls toward min volume at **Max audible distance**. Existing rules use a min distance of zero. Motif applies this distance adjustment after the GM level and the listener’s personal mix. Beyond the radius, or while the source is missing, the cue is silent. When several audio-enabled tokens belong to the same listener, Motif uses the loudest eligible one. **Stereo panning** places a cue to the left or right of the listening token based on its facing. **Top down** follows token facing. **Side facing** centers sounds straight ahead and pans sounds the token faces away from toward the source’s horizontal side. Sounds directly above and below are centered. Turning toward them reduces the rear muffling. **Face** keeps the map’s left and right, with up in front and down behind. Rear sound is mildly muffled, and sound within one fifth of a grid square is centered. Forward move mode uses the token’s facing. Cues that Motif cannot fetch for stereo processing still play through the ordinary audio path. **Volume through walls** sets how much of the distance-adjusted volume passes through blocking Owlbear walls or supported Smoke walls. The percentage applies once per wall crossing. At 50%, one wall passes half the volume, two pass a quarter, and three pass an eighth. Segments that meet at the same crossing count once. At 0% a wall silences the cue, and at 100% ordinary walls leave its volume alone. Open Smoke doors do not count as crossings. Restoring a rule in another scene may require reselecting its source if the object ID changed.

To make a rat squeak every 12 seconds, draw a region, add a rule for the squeak, enable **Loop every**, and enter **12**. Enable proximity and select the rat as the audio source. The first token to enter starts the rhythm. Audio-enabled tokens hear it only while inside the region and in range. Tokens joining an occupied region hear the existing rhythm. The normal **Loop** option is for continuous playback. An interval starts the clip at each beat and cuts a clip short if it extends into the next one.


Looping region sounds with an Enter rule also start for eligible tokens preplaced inside the region when the scene opens. A room-wide region rule starts on the first entry and stops on the last exit when configured that way. A rule with no start event can be started from Auto. Automatic cues stop when the scene closes. Suno embeds use the manual share flow.

In **Active**, expand a cue’s listener list to mute, unmute, or remove a token. The cue’s edit and stop controls apply to the whole entry.

Stopping a timed rule keeps it stopped until the trigger area empties. Removing a listener from a timed rule keeps that token out of the cue until it leaves and re-enters the trigger area.

## Broadcast API

Motif keeps Embers’ instruction envelope and uses its own channel. Pass a Motif library ID in each instruction. Optional `delay` and `duration` use milliseconds. `loops: -1` loops until stopped. The optional source coordinates place a map ripple. Overhead Chat skill cues set `actionSound: true` in `effectProperties` to use positional audio without a map ripple.

```js
await OBR.broadcast.sendMessage("io.github.rin-okay.motif-v2/effects", {
  instructions: [{
    type: "effect",
    id: "silver-bell",
    effectProperties: { source: { x: 200, y: 300 } }
  }],
  spellData: { name: "Silver Bell", caster: await OBR.player.getId() }
}, { destination: "ALL" });
```

The built-in music IDs are `stillwater`, `lantern-lane`, `iron-pulse`, and `lantern-mist`. The built-in sound effect IDs are `silver-bell`, `low-knock`, `soft-sweep`, and `fireball-explosion`. Lantern Mist is a 12-second ambient loop. Fireball Explosion is a short combat cue. Custom IDs are shown in the GM library. A connected GM with Motif handles shared playback. Overhead Chat can send this broadcast alongside its existing Embers call.

## Diagnose a cut-off hit sound

In Owlbear’s developer console, select the Motif background frame, enable **Verbose** log output, and run `localStorage.setItem("motif:trace-sound", "hitmarker")`. The setting applies locally to newly created cues with that name. Press **F** with the maul equipped, then move left into Rin3. Filter the console for `[Motif playback]` and group the events by cue ID.

- `seek-to-shared-clock` followed by `media-playing` at a nonzero position means playback started partway through the clip. `finish-local: media-ended` confirms it reached the file’s end.
- `channel-removed: missing-from-shared-state` before `finish-local` means the shared queue stopped listing the sound first. On the host, `shared-finish-accepted` identifies whether a local or remote listener reported completion.
- `channel-removed: expired` identifies the cleanup timer. `playback-paused` with zero spatial gain identifies an audibility change without removing the cue.

Run `localStorage.removeItem("motif:trace-sound")` to turn tracing off. The diagnostic prints to the local console and does not transmit trace data.

Run the full suite with `npm test` after `npm ci` (Node 24). The automated test uses the real Motif player with a simulated browser media clock. From the Motif source directory, run:

```sh
test_dir=$(mktemp -d)
npx --no-install esbuild tests/playbackCutoff.test.ts --bundle --platform=node \
  --define:import.meta.env.BASE_URL='"/"' --outfile="$test_dir/playbackCutoff.test.cjs"
node --test "$test_dir/playbackCutoff.test.cjs"
```
