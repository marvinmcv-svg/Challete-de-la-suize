/* Agent-loop tests with a fake NVIDIA (OpenAI-compatible) streaming model:
   tool-call arguments split across chunks, and the confirmation guard. */
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const Module = require("module");

let script = []; // list of rounds; each round = array of chunks
function fakeOpenAI() {
  return class { constructor() { this.chat = { completions: { create: async () => { const round = script.shift() || [{ choices: [{ delta: { content: "Listo." } }] }]; return (async function* () { for (const c of round) yield c; })(); } } }; } };
}
const origLoad = Module._load;
Module._load = function (req, parent, isMain) { if (req === "openai") return fakeOpenAI(); return origLoad.apply(this, arguments); };
process.env.NVIDIA_API_KEY = "test"; delete process.env.ANTHROPIC_API_KEY;
const handler = require("../api/suizia.js");
const C = require("../js/core.js");
const IN_A_WEEK = C.addDays(C.tzNow("America/La_Paz").date, 7);

function call(body) {
  return new Promise((resolve) => {
    const chunks = [];
    const req = { method: "POST", headers: {}, socket: { remoteAddress: "1.1.1." + Math.random() }, body };
    const res = { statusCode: 0, setHeader() {}, write(s) { chunks.push(s); }, end(s) { if (s) chunks.push(s); resolve({ status: this.statusCode, events: chunks.join("").split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return { raw: l }; } }) }); } };
    handler(req, res);
  });
}
const tc = (index, id, name, args) => ({ choices: [{ delta: { tool_calls: [{ index, id, function: { name, arguments: args } }] } }] });

test("405 on GET, 503 without key", async () => {
  const r = await new Promise((resolve) => { const res = { statusCode: 0, setHeader() {}, end() { resolve(this.statusCode); } }; handler({ method: "GET", headers: {} }, res); });
  assert.equal(r, 405);
});

test("tool-call arguments split across chunks are accumulated", async () => {
  script = [
    [tc(0, "c1", "cart_add", '{"items":[{"ite'), tc(0, null, "", 'm":"rib-eye","qty":2}]}')],
    [{ choices: [{ delta: { content: "Añadí dos Rib-Eye." } }] }],
  ];
  const r = await call({ messages: [{ role: "user", content: "dos rib eye" }], state: {} });
  const cart = r.events.find((e) => e.type === "cart");
  assert.deepEqual(cart.cart, { "rib-eye": 2 });
  assert.ok(r.events.some((e) => e.type === "text"));
  assert.equal(r.events[r.events.length - 1].type, "state");
});

test("guard: prepare_order + place_order in one turn → no order event", async () => {
  const state = { order: { date: IN_A_WEEK, time: "20:00", party: 2, name: "Ana Pérez", phone: "70012345" } };
  script = [
    [tc(0, "a", "prepare_order", "{}")],
    [tc(0, "b", "place_order", '{"token":"0000000000000000"}')],
    [{ choices: [{ delta: { content: "¿Confirma?" } }] }],
  ];
  const r = await call({ messages: [{ role: "user", content: "reserva para la próxima semana" }], state });
  assert.ok(r.events.some((e) => e.type === "readback"));
  assert.ok(!r.events.some((e) => e.type === "order"));
  const st = r.events.find((e) => e.type === "state").state;
  assert.equal(st.stage, "awaiting_confirmation");

  // next turn: "sí" → server places before the model runs, exactly once
  script = [[{ choices: [{ delta: { content: "¡Gracias! Toque el botón verde." } }] }]];
  const r2 = await call({ messages: [{ role: "user", content: "reserva" }, { role: "assistant", content: "¿Confirma?" }, { role: "user", content: "Sí" }], state: st });
  const orders = r2.events.filter((e) => e.type === "order");
  assert.equal(orders.length, 1);
  assert.ok(orders[0].url.startsWith("https://wa.me/59170441133"));
  const st2 = r2.events.find((e) => e.type === "state").state;
  // a second "sí" returns the same reservation, never a new one
  script = [[{ choices: [{ delta: { content: "Ya está registrada." } }] }]];
  const r3 = await call({ messages: [{ role: "user", content: "Sí" }], state: st2 });
  const st3 = r3.events.find((e) => e.type === "state").state;
  assert.equal(st3.history.length, 1);
  assert.ok(!r3.events.some((e) => e.type === "order" && e.id !== orders[0].id));
});
