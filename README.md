# Overhead Chat for Owlbear Rodeo

Select a character, choose **Set as avatar** in the selection menu, and type into the Overhead Chat panel. Press Enter or click Send. Each character gets one speech bubble at a time. A new line replaces the previous one and stays up for six seconds. The extension displays bubbles for other players even while their chat panels are closed.

## v3.3

Discontinued legacy support for browser-saved character grants, equipment, facing, and quickbars. Recreate any browser-only setup on its character token. Older token backup JSON files still import the fields they contain.

## Install for your group

1. Copy the [GitHub Pages manifest URL](https://rin-okay.github.io/owlbear-overhead-chat/manifest.json).
2. In your Owlbear Rodeo profile, choose **Add Extension** and paste the URL. If your room uses the old Netlify install, disable that copy in the room's **Extensions** menu.
3. Enable the GitHub Pages copy of **Overhead Chat** in the room's **Extensions** menu and reload any open room tabs. The GM enables it for the room and players join normally.
4. Select a placed image on the **Character** layer and choose **Set as avatar**. Use the speech-bubble icon near the top left to reopen chat.

GitHub Pages publishes changes pushed to `main`. The extension loads Owlbear Rodeo SDK 3.1.0 from jsDelivr.

Players need **Update** enabled for characters in the room's Player Permissions. If the GM also enables **Owner Only**, players must own their token. The GM can assign it using the token's **Owner** menu. Players can speak through unlocked characters they have permission to update. The GM can speak through visible character tokens.

## Automatic player hosting

In **GM Assign → Host**, the active GM can let a connected player host gameplay while the GM is disconnected. Other GMs still use the same Host tab to sync, claim, or review a private handoff. When the GM returns to the same hosting browser, normal GM hosting resumes automatically. Everyone should reload the room to use the same release.

Enabling this feature shares the room’s custom combat and Motif definitions with players through compressed Owlbear room metadata. It publishes the combat catalog, friendly-fire settings, skill status, and sound definitions. Players use their own token permissions to execute casts. Protected scene administration, hidden targeting information, Forge damage, and multi-token effects that require the GM stay under GM control. Direct audio cues can play when the browser allows audio. Motif’s GM-only scene controls and private or embedded playback keep their existing behavior.

**Relay general chat to Discord through Cloudflare** is a separate checkbox. The active GM first connects the existing backup Worker under Data and saves their webhook under Overhead Chat’s GM settings. Saving Host settings sends the webhook to the Worker and publishes a separate room relay key. The Worker can relay general chat during the GM’s absence. The GM’s browser resumes its normal direct mirroring upon return.

## Cloud backup

In **GM Assign → Data → Cloud backup**, enter your Cloudflare Worker URL and backup access key. Select Overhead Chat, Motif custom sounds, or both. The active host’s browser checks as soon as it starts hosting, then every 20 minutes while open. Unchanged data makes no upload. The extension pauses a section if local data has fewer records or a newer cloud revision conflicts with it. **Review cloud backup** opens a selective restore preview. **Backup history** also lets you open older versions by section. Restore requires an open scene.

Cloud backups cover the host’s combat definitions and settings, spell sounds, saved player profiles, character library, and Motif custom sounds. Artwork and audio remain links. Use the local backup controls for placed tokens, the current scene’s Motif automations and listeners, or your personal Motif mix. Cloud backups exclude legacy quickbars, private keyboard preferences, and Discord credentials.

The room remembers only the Worker URL, enabled sections, and confirmed cloud revisions. Store the backup access key outside Brave so you can reconnect after clearing browser data or switching hosts. Anyone with that key can read and write the room’s cloud backup. Share it only with GMs you trust with that data. See [Worker setup](./cloudflare-backup/README.md).

## Test locally

With Python 3 installed, name the checkout folder `owlbear-overhead-chat` and run this in its parent directory.

```sh
python3 -m http.server 5173 --bind 127.0.0.1
```

Add `http://localhost:5173/owlbear-overhead-chat/manifest.json` to your Owlbear Rodeo profile using the same steps. Use a shared HTTPS address to test with players on other devices.

Try two messages in quick succession, then move the token and confirm the latest bubble stays attached and disappears. Repeat from a player account with Owner Only enabled to check the ownership filter.

All chat tabs are visible to everyone in the Owlbear room. The public chat dropdown starts on **general** and also offers **rin's room** and **kim's room**. Messages and dice results go to the log for the chat room selected when you send. Overhead bubbles are still public to the Owlbear room. Use them for tokens the room is meant to see. Fog is not a privacy boundary for broadcasts. The transcript keeps the latest 1,000 messages across all chat rooms in memory for the current room tab. Switching chat rooms shows the latest 100 messages in that room, and **load older messages** shows earlier messages in batches. Closing the chat panel keeps the transcript. After reloading or rejoining, Overhead Chat asks a connected GM running the updated extension for the last two minutes of chat. Recovery covers messages received by that GM during their current room session. Avatar selection is remembered for this room in the same browser.

With an Owlbear scene open, use F1 or the Focus Overhead Chat toolbar icon to open and focus chat. Use F2 or the Move Chat Avatar toolbar icon to open chat in move mode. With chat focused, F3 centers the view on your saved chat avatar at the current zoom. Turn on camera follow mode in settings or press F4 to keep the avatar centered as it moves. F4 toggles the setting, which is saved for this room in your browser. If keyboard focus leaves move mode, the chat box shows **controls inactive**. Press **F1** to focus chat or **F2** to resume movement. The shortcuts use your saved avatar regardless of the map selection. The move button also enters move mode. In chat mode, pressing your send shortcut (Enter by default) with an empty message enters move mode. WASD moves it by one grid interval. Auto mirror token is on by default and turns your token in place when you press the opposite horizontal direction. Change it in Settings → Movement and Targeting. The next movement command in that direction takes a step. The arrow keys or Alt+WASD pan the camera one cell without moving the avatar. Bind Toggle look mode in Keyboard Settings to use WASD for camera movement. The toggle or Escape returns to avatar movement. If camera follow is enabled, it resumes when the avatar moves or you recenter it. On square grids, a regular step from off-grid snaps to the next cell center along that axis. If that center is less than an eighth of a cell away, the step continues to the following center. Hold Shift to move exactly half a cell without snapping. Q or comma rotates left, and E or period rotates right, 15 degrees at a time. Shift+Q and Shift+E turn left and right by 90 degrees. Hold a rotation key to keep turning. Press R to mirror the avatar horizontally. F1 or Escape returns to typing. Space or Enter also returns to typing when focus is on the move button or chat field. Click anywhere in the chat panel to use its controls while staying in move mode. Text fields, dropdowns, and dialogs handle their own keys while focused. Clicking the map still suspends chat controls.

In the person tab, open **avatar** to crop an Owlbear attachment into a 256×256 circular PNG. Zoom and drag the image, choose a border color, then save it to Characters through the Owlbear upload picker. Use **choose character** and **make this my avatar** to select a Characters asset. The tool reuses a matching token you own in the scene or places one at the center of your view.

The **quickbar** subtab saves artwork, emotes, spells, skills, weapon attacks, and granted buffs or debuffs on the selected avatar token. Select **Melee weapon attack** or **Ranged weapon attack** to use the equipped weapon, or select a granted weapon by name to use it directly. In Move Mode, an effect slot toggles the buff or debuff. Each token has its own slots. Use GM Assign and the token’s quickbar editor to recreate any setup that was only saved in an older browser. The GM’s **talk as** slots and physical key bindings are player preferences.

Assignments, teams, spell parameters, equipment, and facing use token metadata. Shared catalogs are saved in the active GM’s browser for the room. Existing token stats and Motif listener settings keep their original metadata keys.

The GM can turn on **habbo hotel mode** in the **gm** tab for pixel-style bubbles. They rise from the spot where each message was spoken, stack above newer bubbles, and disappear after roughly six lines of travel. Set **bubble scale** to resize new bubbles and scale the distance they rise per step. The room default is 2×.

[Owlbear Rodeo's extension installation guide](https://docs.owlbear.rodeo/extensions/tutorial-hello-world/install-your-extension/) · [Owlbear Rodeo's player permissions guide](https://docs.owlbear.rodeo/docs/permissions/)

## Keyboard settings

Press **F10** from the map, chat, or hotbar to open Keyboard Controls. You can also click the **Keyboard Controls** toolbar icon or open **avatar → bindings → keyboard settings**. The physical slash-position shortcut works in those panels when you are outside a text field. Use the same shortcut, F10, Escape, or the Close button to close the editor. Closing it returns focus to active Move mode. F1–F4, F6 (Saving Throw), F8 (GM Assign), and F10 are fixed. You can assign a second **Saving throw** shortcut in Keyboard Settings. The editor saves per player, room, and browser. Existing skill hotkeys migrate automatically. Shift+Enter still adds a new line with the default chat binding.

Drag an action from **Unassigned** onto the keyboard, or double-click its name and press a key without modifiers. The old action on that key moves to Unassigned. Drag an assigned action to the sidebar or use **Unassign** to clear it. Select Shift, Ctrl, Alt, or Ctrl+Shift above the keyboard to preview its shortcuts. Movement, targeting, chat, hotbar, spells, quickbar slots and their prompt choices all use the same bindings. A quickbar binding also supplies that numbered choice in spell-level and projectile prompts. Modifier shortcuts always follow their base key. Keyboard Settings and the quick assignment buttons group actions under **Spells**, **Attacks**, **Buffs**, and **Other**. Click a group heading to collapse it.

Within extension panels, the shortcuts use physical key positions. For example, the hotbar toggle is the second key to the right of 0 on a standard number row, even if the keycap isn't marked `=`. Auto uses the browser’s reported keyboard labels when available. If the labels do not match, choose your layout under **Keyboard labels**. Changing these labels keeps your existing shortcuts. On traditional AZERTY, use the unshifted number row for default quickbar slots. F1 and F2 also work from the map. Use the first key to the right of 0 (minus on US keyboards) to open or close the quickbar. The two buttons under **avatar → bindings** open or close their respective bars with the mouse.

## Combat log

Click **combat log** in Overhead Chat to open the bottom-right panel. It stays open while you use the map. The avatar has the same move-mode controls while the log has focus. Press Space to focus chat, or use it to confirm a map target while targeting. The log shows recent casts, targets, misses, blocks, and the dice behind rolled damage. Combat history starts when you join the scene and clears on a scene change.

For each damaging hit, the GM can choose **full**, **half** (rounded down), or **custom** and apply damage to the target’s mapped current HP in Forge!. The custom choice opens an amount dialog. Press Enter to confirm and apply. Hits with no extension damage roll accept a custom amount. Set current HP on the Forge! unit first. Hits with mixed damage have a separate **full**, **half**, and **custom** row for each type. Each row applies or undoes its own amount. Use **⟲** to reverse a damage application.

In targeting mode, press Tab or Shift+Tab to snap to reachable tokens. The cycle starts nearest your marker, skips blocked targets, and checks the active spell’s range and targeting rules when one is ready. Use the movement keys to aim beside a snapped token, then confirm the marker’s final position.

## Skill hotkeys with Embers

**Melee weapon attack** and **Ranged weapon attack** use the weapons selected in Loadout. Under **Attacks**, assign a shortcut to any other granted weapon to attack with it directly. This does not change the equipped weapon. Individual weapon actions and newly granted spells start unassigned. Legacy spell defaults and saved player bindings are kept.

Heart Shot marks one hit target. It uses level 1, 2, or 3 to apply heart marker 3, 2, or 1 respectively. Heart Fireball is a level-3 spell. It bursts into a heart circle and applies marker 3 to affected targets. Both spells are available through GM grants. Assign their initial shortcuts in Loadout or Keyboard Settings.

In move mode, hold Ctrl and press a spell’s hotkey to aim it at the map. For spells that can be upcast, hold Ctrl+Shift and press the hotkey, then choose a level with 1–9. Move the marker with WASD and press Space to cast or Esc to cancel.

Open the GM assignment window from **Skills → Assign** or right-click a character token and choose **Assign** to open it with that token selected. As GM, press **F8** from the map, chat, combat log, or hotbar to open Assign. Escape closes Assign and saves its working state for this browser tab, including the selected character, active editor, and unsaved fields. F8 resumes that work or preselects a single map selection on the first open. Right-click **Assign** on a different token to start there. Under **Token → Skills**, search and filter spells, weapons, ranged weapons, and skills. Check a box to grant the entry with defaults. Click a configurable spell’s name to set its per-token options, then click **Grant**. A check and sparkle identifies a grant with customized settings. Custom definitions have a **Custom** label in the Skills list. The active host can right-click one and choose **Delete** to remove its definition from the combat catalog. Tokens lose access to the deleted action. Token teams are under **Token → Other**. Room-wide skill hotkeys and friendly fire are under **Overhead Chat → GM → Combat**.

In **Stats**, edit the selected token’s ability scores, AC, level, proficiency bonus, and spell level, or let players edit their own stats. In **Create**, save a new weapon, ranged weapon, skill, or special ability. To change an existing weapon or skill, right-click it in the catalog and choose **Edit**. Weapon changes apply to all tokens using that definition in the room. Grants are saved on each token. Definitions stay in the active GM’s browser for the room.

A weapon defines its damage dice, flat damage bonus, ability modifier, damage type, and Embers animation. A saved to-hit bonus gives you a **Roll to hit** button in the combat log. Map collision still determines which tokens the attack reaches. **Bite** is a melee weapon with 1d4 piercing damage plus Strength by default. Its Embers animation is centered one square ahead of the token. Assign a Motif sound effect to play when the attack is cast. Motif must be installed in the room, and listeners need an audio-enabled token. A custom skill or ability can use the equipped melee or ranged weapon, add damage dice, and offer a saving throw in the combat log. For example, Trip Attack with a melee weapon, 1d8 bonus dice, and a Dexterity save turns a 1d8+1 longsword strike into 2d8+1+STR modifier and offers a Dexterity save on hit.

Use **Token → Other → Token backup** to export or restore a character’s stats, grants, teams, spell options, equipped weapons, facing and quickbar. Token exports include referenced combat definitions and links to artwork and custom emote assets. The image bytes stay in Owlbear’s asset storage. If a linked asset is unavailable in the destination, reselect or upload a replacement. Older token backup files can still restore their stats and grants.

### Buffs, debuffs, and saving throws

In **GM Assign → Create → Effect**, set the duration and animation, then check which rolls the effect modifies. Saving throws share modifiers across the checked abilities by default. Check **Assign saves individually** for separate values, and check **All saves** for every ability. Attack and save adjustments can set advantage or disadvantage and add or subtract flat bonuses and dice. Save adjustments can apply to all six abilities or individual saves. Damage adjustments can be limited to certain attacks and can end after the first qualifying damaging hit. Damage dice use the original attack’s damage type.

Use **GM Assign → Token → Buffs & debuffs** to grant an effect, or select its name to change its duration and damage bonus for that token. Right-click a definition and choose **Create from** to make a copy, or choose **Edit** to change its defaults. Rage starts with Strength-save advantage and +2 damage on Strength melee attacks. Sneak Attack starts with +2d6 on the next melee or ranged weapon hit. Arm it when it qualifies at your table. The hit ends the effect, and you can also end it manually. A custom token grant can change that to +4d6 for that token. Bind a granted effect in **Skills → Loadout** or **F10 Keyboard Settings**. The keyboard editor offers combat bindings for the current avatar’s grants. Press that key in Move mode to start or end the effect.

In **GM Assign → Token → Skills**, right-click a spell and choose **Edit**. The **Applied effect** form is below **Animation + sound**. Bless uses its usual friendly targets and applies the editable Bless effect by default, adding 1d4 to attack rolls and saves. Existing effects keep the definition they were activated with. Reapply to use an edited definition.

Under **Skills → Stats**, ability save fields show their base bonuses. Leave a field blank to use the ability modifier. Active bonuses appear in green and penalties in red. Click the die beside a save to roll it. Right-click the die for advantage or disadvantage. Press **F6** or use the **Saving Throw** sidebar tool to choose a save in a popup. Both controls add the result to the combat log. Hover over the result to see the dice. Token owners and GMs can activate granted effects and decrement the duration of an active effect at the bottom of Stats. At zero, the effect and loop end. Overhead Chat applies effects to its combat attack, save, and damage rolls. Ordinary typed dice expressions use the notation you enter. Enable **Roll from combat log** to show the attack-roll button and roll damage manually. Attack-roll results are separate from map collision.

For damage adjustments, select **Match attack** to keep the attack’s damage type or choose a separate type for the effect’s dice and flat modifier. The combat log shows each damage type separately.

The definition and spell links are stored in the Owlbear room. Grants and active effects are saved on the token. Save bonuses are included in token exports. Chronicle imports the six saving throw bonuses alongside the other selected stats.

### Import a Chronicle! character

In **GM Assign → Token → Other**, select a token, then choose **Import from Chronicle!** and open a D&D 5e character export. Review each action and choose an existing spell or attack, create a melee or ranged attack, map or create a buff or debuff, or skip the row. The preview suggests matches and detects possible effects from action names, damage formulas, and notes. Review the effect’s duration, roll modifiers, and damage type before importing. New effects are saved in the room and granted to the selected token. When mapping to an existing effect, Chronicle damage and duration overrides apply only to that token. Choose a damage type manually when the source lists a weapon category instead of a damage type. The optional stats checkbox applies the six ability scores, saving throw bonuses, armor class, level, and the standard proficiency bonus for that level. Existing grants are kept. A custom attack or effect created by the import is tagged with its intended token. In the GM assignment lists, select that token to see its imports, or check **Show imports for other tokens** to see them from any token. **Assigned only** further narrows the list to checked grants for the selected token.

An imported attack can use custom dice, a flat damage bonus, a damage type, and a to-hit bonus. The preview includes the Chronicle primary ability modifier in the flat damage bonus. An attack mapped with overrides gets a custom definition for the selected token. A damaging spell with editable damage uses its token-specific formula, including per-beam damage for Eldritch Blast. Magic Missile and spells with fixed or non-damage effects can be granted with their existing behavior. Utility actions and specialized damage expressions need a manual mapping. Importing does not assign key bindings or equip weapons.

### Local campaign backup

Open **GM Assign → Data** in the scene you want to back up. Choose **Overhead Chat**, **Motif**, or both, then select **Download backup**. The browser handles the destination. The file contains the selected extensions’ data from the GM’s browser and the open scene. Overhead Chat includes the room catalog and combat settings, the saved player roster, and character token data with current quickbars. Motif includes custom sound definitions and URLs, the GM’s mix, scene triggers and regions, automation rules, the player-casting setting, and token listeners. Legacy browser quickbars are excluded. Artwork and audio are references. Downloads contain campaign and roster information, so keep them somewhere private.

To restore, open the destination scene, choose the backup file, and review its creation time, elapsed age, current and backup counts, and the records to be added, overwritten, or skipped. The age is measured against the preview time. You can download the current state from the preview as a recovery copy. Choose **Overhead Chat**, **Motif**, or both under **Restore from this file**. Clear any individual parts you want to leave alone. For a catalog-only restore, select **Combat catalog and settings** and clear the remaining parts. This tab also accepts older standalone catalog files, which have no saved timestamp. The preview updates as you change your selection. Select **Restore selected** to apply it. The preview refreshes if the destination data changes before you apply it.

Catalog entries, spell sounds, Motif sounds, triggers, and automations merge by ID. Incoming values replace matching settings. Overhead Chat checks token IDs in the original room and otherwise requires an exact, unique name in both sets. Motif matches listener tokens by ID or exact, unique name. Unmatched tokens are skipped. Review Motif trigger coordinates when using a different scene. Player profiles follow the existing roster import rules, including retaining an equally recent or newer profile. Between rooms, profiles are copied and can be relinked by the GM. A backup can update tokens in the open scene. Create or place any missing tokens before restoring their data.


Players choose their granted equipment and assign hotkeys under **Skills → Loadout**. A custom skill uses the same targeting, quickbar, and hotbar controls as the built-in skills. The GM must turn on **Enable skill hotkeys** in **Overhead Chat → GM → Combat** and stay connected to approve casts. Embers plays most attack animations.

A token’s **Spell Level** sets the highest level it can cast, from 0 (cantrips only) to 9. Existing tokens start at 9 until a cap is saved. Players can see the cap under **skills → stats**. GMs edit it under **GM Assign → Token → Stats**, and **editable stats for players** also lets eligible players edit it. Attempts above the cap show a private notice in the player’s chat.

Magic Missile (**G**) fires three staggered darts at level 1. Hold **Shift** and press its bound hotkey, then press **1–9** on the number row to choose the spell level, or **Escape** to cancel. Each level above 1 adds another dart. The darts share the current aim, and each hit rolls and displays its own 1d4 + 1 force damage.

Overhead Chat plays Magic Missile and Eldritch Blast directly on each client using [JB2A’s free animations](https://github.com/Jules-Bens-Aa/JB2A_DnD5e), licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Each projectile gets its own video playback slot. This keeps the first Magic Missile after a reload and overlapping casts from sharing an animation. Multiple Eldritch Blast beams on the same path start 150 ms apart so they can be counted. Beams on distinct paths start together. The visual timing has no effect on targeting, damage rolls, or hit markers. Reload the room on each client to load the updated renderer. Embers still renders the other spell and skill animations.

Ranged Weapon Attack (**N**) is available after the GM grants at least one ranged weapon variant under Skills → Assign. Pick a granted variant in your avatar’s skill loadout. Stock ranged variants default to 1d8 + Dexterity modifier, piercing, with a 30-cell range. The attack stops at an eligible token or a blocking wall and uses the room’s existing damage roll setting.

Burning Hands (**H**) rolls 3d6 fire damage at level 1. Fireball (**K**) rolls 8d6 fire damage at level 3. To upcast either spell, hold **Shift** and press its hotkey, then choose a level on the number row. Each level above the spell’s base level adds 1d6. Each hit uses the same damage roll. The combat log offers a Dex save for each hit token. The player or GM rolls it through chat, and the GM can apply full or half damage after resolving the save.

Eldritch Blast (**U**) fires along your facing, toward the selected target, or toward your map marker. It reaches up to 24 cells. Forward casts stop at the first eligible token. Aimed projectile spells pass through intervening tokens, and blocking walls stop both kinds of casts. It rolls 1d10 force damage per beam, with extra beams at token levels 5, 11, and 17. Select up to one token per beam to split a cast. When there are extra beams, chat asks how many to send to each target. The same targeting and allocation rules apply to Magic Missile. With a single target, all beams share its aim point and the hit marker shows their combined damage.

Misty Step (**I**) moves your avatar to a map target within six cells and plays mist at both ends. When a spell opens targeting, position the marker with **WASD** and press **Space** to cast. When you open targeting with **Z**, **Space** sets the marker for later use. You can land on an occupied space. Blocking walls still stop the cast if they cross the path or overlap the landing space.

Shatter (**O**) uses the map marker or a single selected token within 12 cells. Its radius defaults to two cells and can be changed per token in **Skills → Assign**. The blast rolls 3d8 thunder damage once at level 2, plus 1d8 per spell level above 2. Hold Shift and press its hotkey, then choose the spell level on the number row. The combat log offers a Constitution save for each hit token.

Shield (**L**) is a first-level spell that applies to your own avatar. Cast it once to play the intro and attach the looping blue shield, and cast it again to remove it. A token with Shield active when Magic Missile is cast takes zero damage from its darts and shows **blocked** for each impact.

Sleep (AFK) is available to every token. In move mode, press 0 to toggle the sleeping symbol on your own avatar. Slot 0 can also be reassigned in the quickbar.

Bless (default **B**) uses the same team assignments. With no selection, Bless affects the caster and randomly fills the remaining slots with allies in range. With a selection, it affects only the selected eligible allies, including the caster if selected. The GM can set the range and maximum recipients in **Skills → Assign**. The defaults are six cells and three targets at level 1. Hold Shift and press its hotkey, then choose a spell level to add one target per slot level above 1. Cast again to remove this caster’s Bless graphics. Bless uses the [JB2A loop from Embers](https://github.com/ArmindoFlores/embers).

Use **Token teams** under **GM Assign → Token → Other** to assign any combination of the six teams to a token. Tokens are allies if they share at least one team. Team assignments follow the token. **Friendly fire** in **Overhead Chat → GM → Combat** defaults to **enabled**, so all eligible targets can be hit. **Disabled** lets projectiles pass through allies and excludes allies from all hit markers. **AoE** lets projectiles pass through allies and applies allied hit markers to Fireball’s explosion, the Burning Hands cone, and Shatter.

Melee attacks show rolled weapon damage on the first character token struck within one grid width along your avatar’s facing. In Assign → Create, weapon and skill definitions have Stats and Animation + sound subtabs. Right-click a weapon and choose Create from template to start a new definition from its settings. Weapon damage markers, swing sounds, and miss sounds have their own percentages, which default to 45%. On hit plays with each hit marker. Use Edit beside a spell to set its Motif cast, hit, miss, and loop cues. Area spells label the miss field AoE and play it once per burst, including when no target is hit. Set the cast delay from casting and the miss or AoE delay from impact. Bless, Shield, and Sleep loop while active. Other spell loops stop automatically. Blocking walls stop the hit. A melee strike opens a closed, unlocked Smoke & Spectre door at the point of impact. Players can do this when Smoke & Spectre’s Players See Doors setting is on. Melee attacks, projectiles, and cones turn the avatar toward a single other selected character token before casting. When aimed at a selection, Magic Missile, Fire Bolt, and Fireball can travel farther than their forward-cast range. Melee reach and Burning Hands length still apply. With no target selected, skills fire forward. Magic Missile travels up to eight grid widths, Fire Bolt up to 24, and Fireball up to 30 on a forward cast. Forward casts stop at the first eligible character token, blocking native wall, or active Smoke & Spectre obstruction. Aimed spell projectiles pass through intervening tokens. Open doors and nonblocking windows let projectiles through. Explicitly hidden tokens, Spectres, and audience-restricted Smoke walls are omitted from shared collision effects. Fire Bolt deals 1d10 fire damage to the first token struck, increasing to 2d10, 3d10, and 4d10 at token levels 5, 11, and 17. Magic Missile shows one rolled damage marker per dart. An aimed Fireball explodes at the selected token’s center or the map marker unless a wall stops it. The explosion is eight cells wide by default and shows the rolled damage over every other eligible token whose hit circle overlaps the blast and whose center has a clear path to the impact. Hit markers are visible in the scene and don’t change hit points. Burning Hands plays a cone (three cells long by default) and marks each eligible token it reaches around the caster’s facing. Blocking walls provide cover. Hit markers provide visual feedback. Resolve any remaining damage, saves, and elevation at the table.

## Discord relay

In a Discord text channel, create an incoming webhook under **Edit Channel → Integrations** and copy its URL. As the Owlbear room GM, open the **gm** tab, paste the webhook URL under **discord mirroring**, and use **send test**. To start sending new messages, turn on **mirror new general messages** and save. To include the other tabs, also enable **also mirror the other public chat tabs**. Existing relay settings default to General after the update.

The relay runs while the configured GM has the Owlbear room tab open. It mirrors new public Overhead Chat messages in the selected scope. The relay only runs from Owlbear to Discord and starts with new messages. Use one configured GM browser per room. The webhook URL stays in that browser’s local storage for that GM and room.

## Rolling dice

Start a message with `/r` followed by the dice expression, such as `/r 1d20+7` or `/r 2d20kh1`. Hover over a result in the chat log to see the expression and dice breakdown.

With Rumble! off, everyone in the Owlbear room running Overhead Chat, including the roller, sees the same 3D toss in a temporary popup. The popup animates up to eight standard dice (d4, d6, d8, d10, d12, d20) and shows the roll totals. Custom dice and dice beyond the preview limit still count in the chat result.

Roll `/r 1d100` or `/r 1d%` for percentile dice. The tens die (00–90) and the ones die (0–9) add together, with 00 + 0 counting as 100. Keep and drop modifiers apply to the combined percentile value.

The dice use the roller’s bubble fill for the body, text color for the numbers, and bubble border for the 3 px edges. The tray shows each die and modifier in the final calculation, with dropped dice struck through.

The shared replay uses the [Dicesuki](https://github.com/donovan-yohan/dicesuki) solo WebAssembly physics engine by Donovan Yohan (MIT), pinned to commit `8fae459b1b31a112d918ec3897e66c5f67b5e409`. Its Rapier simulation produces the faces and motion for the 3D dice. The popup uses Dicesuki's basic white dice styling and [face numbering](./DICESUKI-LICENSE.md).

The GM can enable **use rumble! for dice rolls** in the **gm** tab to use Rumble’s notation and dice animations. Open Rumble! in the room before rolling in Overhead Chat.


## Player characters across scenes

In **GM Assign → Token**, select a prepared character, open **Other**, check **Register as a player character**, and assign its **Player owner**. Each player can have one registered character per room. Under **GM Assign → Players → Player characters**, use the library dropdown to choose a saved character and change its owner, even when its token is absent from the scene. **Place token** adds the selected character at the current scene’s entry point and keeps its registered owner. If its token is already in the scene, no copy is created. A verified **Discord Arrivals** token is registered automatically if its player does not already have a library entry.

New scenes use map coordinates **0, 0** for character placement. An existing Discord Arrivals spawn point takes precedence over that default. To set a custom entrance, select an item there, open **GM Assign → Players** and choose **Set map entry**. Use **Disable placement** to prevent new character placement in that scene. A player reconnects to their registered token when it exists in the scene. Otherwise they can open chat and choose **Place my character** while the active GM is connected. Characters use Owlbear’s native ownership and Character Update permissions. The former scene retains its token and position. Registered characters carry their art, stats, grants, equipment and quickbar.

The library is saved for the room in the active GM’s browser and included in Overhead Chat campaign backups. After restoring into another room, assign the player owners in the library before using placement. Custom entry points are configured in each destination scene.

## Player profiles

Enter a **Name** in Overhead Chat settings on your usual device to create a saved profile while the active GM is connected. The GM’s browser saves your named settings and updates them as you edit. On a clean device, join with the same Owlbear identity and choose **Restore settings** when prompted. Players with a new guest identity can ask the GM to select their saved profile in **GM Assign → Players** and send an offer to the new connection.

The **Players** tab can export and import the roster. Each roster and its chat name and appearance settings are scoped to its room. Importing into a different room creates room-local copies, clears custom skill shortcuts from the other room, and leaves the new profiles ready for the GM to link to players. Room-less older roster exports are treated as transfers. Preferences include keyboard bindings, explicit keyboard layout choice, chat appearance, hotbar options, camera follow, mirroring, quickcast, and the personal Motif mix. Auto keyboard detection runs on each device. Character quickbars, equipment, and grants stay with their tokens.


### Multiple GMs and hosting

Open **GM Assign → Data** to see the primary GM, current host, and connected co-GMs. Co-GMs can edit tokens, grants, custom definitions, character registrations and placements, and room settings through the active host. Backup, restore, profile deletion and unregistering a character use the current host’s controls.

Use **Sync from host** to save an encrypted transfer of the host’s combat settings, catalog, player roster, character library, and Motif custom sounds to this browser. The transfer keeps credentials, the host’s personal mix, and scene tokens outside the snapshot. When the host’s connection expires, any connected Owlbear GM can claim hosting with a saved sync or their browser’s own data. A claim with no saved library leaves existing scene tokens usable and portable character placement may be unavailable.

When the primary GM returns while a co-GM hosts, choose whether to reclaim with the current data, reclaim with the primary GM’s browser data, or leave the co-GM hosting. Replacing browser data leaves scene items and positions in place. All GM clients should use the current release for consistent hosting and permissions. Owlbear’s native GM tools are governed by Owlbear itself.

A connected co-GM also keeps a private copy of combat settings. If there is no full campaign sync, this copy can carry the combat catalog into a claim. If a takeover still lacks definitions, the returning primary GM can use **Send combat data to host**. The host uses **Review combat data** to add missing definitions, spell sounds, and settings while preserving existing values and scene tokens.
