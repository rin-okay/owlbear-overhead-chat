import assert from "node:assert/strict";
import test from "node:test";
import { chatRollCompletions, namedChatCheck, namedChatSave, setupChatRollCompletion } from "../chat-roll-completion.js";
import { rollBubbleText } from "../roll-presentation.js";
import { checkNotation, savingThrowNotation } from "../saving-throws.js";
import { ABILITIES, SKILL_ABILITIES, TOKEN_STATS } from "../stats.js";

test("the dice example only completes an incomplete example prefix", () => {
  assert.deepEqual(chatRollCompletions("/r"), ["/r 1d20"]);
  assert.deepEqual(chatRollCompletions("/r "), ["/r 1d20"]);
  assert.deepEqual(chatRollCompletions("/r 1d"), ["/r 1d20"]);
  for (const draft of ["/r 2", "/r 1d6", "/r 1d20", "/r 1d20+2", "say /r p", "/r p\nhi"]) {
    assert.deepEqual(chatRollCompletions(draft), []);
  }
});

test("every named skill and ability resolves to a check using the token's stats", () => {
  for (const [key, name] of Object.entries(ABILITIES)) {
    assert.equal(namedChatCheck("/r " + name.toUpperCase()), key);
    assert.equal(namedChatCheck("/r " + key), key);
    assert.equal(namedChatCheck("/r " + name + " check"), key);
    assert.equal(namedChatSave("/r " + name.toUpperCase() + " SAVE"), key);
    assert.equal(namedChatSave("/r " + key + " save"), key);
    assert.deepEqual(chatRollCompletions("/r " + key), ["/r " + name + " save", "/r " + name + " check"]);
  }
  for (const name of Object.keys(SKILL_ABILITIES)) {
    assert.equal(namedChatCheck("/r " + name), name);
    assert.ok(chatRollCompletions("/r " + name[0]).includes("/r " + name));
  }
  assert.deepEqual(chatRollCompletions("/r animal h"), ["/r animal handling"]);
  assert.equal(namedChatCheck("/r per"), undefined);
  assert.equal(namedChatCheck("/r 1d20"), undefined);
  const token = { metadata: { [TOKEN_STATS]: { scores: { wis: 16 }, skillBonuses: { perception: 7 } } } };
  assert.equal(checkNotation(token, namedChatCheck("/r perception")), "1d20+7");
  assert.equal(checkNotation(token, namedChatCheck("/r wisdom")), "1d20+3");
  const trained = { metadata: { [TOKEN_STATS]: { scores: { wis: 16 }, saves: { wis: 7 } } } };
  assert.equal(savingThrowNotation(trained, namedChatSave("/r wisdom save"), "normal"), "1d20+7");
  assert.equal(checkNotation(trained, namedChatCheck("/r wisdom check")), "1d20+3");
});

test("Tab accepts and cycles the original prefix while normal typing can replace the ghost", () => {
  const on = {};
  const preview = { children: [{}, {}] };
  const input = {
    value: "", selectionStart: 0, selectionEnd: 0,
    addEventListener(event, fn) { on[event] = fn; },
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end; },
  };
  function type(value) {
    input.value = value;
    input.setSelectionRange(value.length, value.length);
    on.input();
  }
  function press(key, props) {
    let handled = false;
    on.keydown({ key, preventDefault() { handled = true; }, ...props });
    return handled;
  }

  setupChatRollCompletion(input, preview);
  on.focus();
  type("/r");
  assert.equal(preview.children[1].textContent, " 1d20");
  assert.equal(input.value, "/r");
  type("/r 2");
  assert.equal(preview.hidden, true);
  type("/r p");
  assert.equal(preview.children[1].textContent, "erception");
  for (const name of ["perception", "persuasion", "performance", "perception"]) {
    assert.ok(press("Tab"));
    assert.equal(input.value, "/r " + name);
  }
  assert.equal(press("Tab", { shiftKey: true }), false);
  press("Escape");
  assert.equal(press("Tab"), false);
  type("/r animal h");
  assert.ok(press("Tab"));
  assert.equal(input.value, "/r animal handling");
  assert.equal(press("Tab"), false);
  for (const [key, name] of Object.entries(ABILITIES)) {
    type("/r " + key);
    assert.equal(preview.children[1].textContent, name.slice(key.length) + " save");
    for (const kind of ["save", "check", "save"]) {
      assert.ok(press("Tab"));
      assert.equal(input.value, "/r " + name + " " + kind);
    }
  }
});

test("check bubbles show the check name and its rolled bonus", () => {
  const checkBubbleText = (check, roll) => rollBubbleText(roll, { check });
  assert.equal(checkBubbleText("persuasion", { notation: "1d20+5", total: 17 }), "persuasion (+5): 17");
  assert.equal(checkBubbleText("str", { notation: "2d20kl1-2", total: 4 }), "strength (-2): 4");
  assert.equal(checkBubbleText("stealth", { notation: "2d20kh1+1d4+3", total: 21 }), "stealth (+1d4+3): 21");
  assert.equal(checkBubbleText("perception", { notation: "1d20+0", total: 12 }), "perception (+0): 12");
  assert.equal(checkBubbleText(undefined, { notation: "1d20+0", total: 12 }), undefined);
});
