// Button repeat under fast-forward (01-input.js) and Faraway's dollars (06-state.js).
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load, set } = require("./harness");

test("held buttons repeat at the same real-time pace at every speed", () => {
    const Input = { keyRepeatWait: 24, keyRepeatInterval: 6 };
    const TouchInput = { keyRepeatWait: 24, keyRepeatInterval: 6 };
    const ctx = load({ Input, TouchInput, SceneManager: { _scene: null }, ConfigManager: { omoridsFastForward: 3 } });
    ctx.omorids.applySpeed(2);
    assert.equal(ctx.omorids.appliedSpeed, 4);
    assert.deepEqual([Input.keyRepeatWait, Input.keyRepeatInterval], [96, 24]);
    assert.deepEqual([TouchInput.keyRepeatWait, TouchInput.keyRepeatInterval], [96, 24]);
    ctx.ConfigManager.omoridsFastForward = 0; // X1.5, straight from X4: scaled from the game's values
    ctx.omorids.applySpeed(2);
    assert.deepEqual([Input.keyRepeatWait, Input.keyRepeatInterval], [36, 9]);
    ctx.omorids.applySpeed(1);
    assert.deepEqual([Input.keyRepeatWait, Input.keyRepeatInterval], [24, 6]);
});

test("money after a fight is dollars in Faraway only", () => {
    const ctx = load();
    const line = "You got 50\\G!";
    set(ctx, { SceneManager: { currentWorldIndex: () => 2 } });
    assert.equal(ctx.omorids.dollarText(line), "You got $50!");
    assert.equal(ctx.omorids.dollarText("Pay \\V[5]\\G."), "Pay $\\V[5].");
    assert.equal(ctx.omorids.cleanText(line), "You got $50!");
    set(ctx, { SceneManager: { currentWorldIndex: () => 1 } });
    assert.equal(ctx.omorids.dollarText(line), line);
});
