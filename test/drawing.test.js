const test = require("node:test");
const assert = require("node:assert/strict");
const { validate, modelTool, marks, tool } = require("../app/commands");
const { InvalidPlan } = require("../app/commands");

const ok = (step) => validate([{ effect: "none", ...step }])[0];
const bad = (step) =>
  assert.throws(() => ok(step), InvalidPlan, JSON.stringify(step));

test("free drawings are checked before anything shows", () => {
  const pen = ok({ action: "pen", points: [10, 20, 30, 40, 0, 1000] });
  assert.deepEqual([pen.x, pen.y], [10, 20]);
  ok({ action: "marker", points: Array(96).fill(5), color: "yellow" });
  ok({ action: "card", x: 1, y: 1, text: "One\nTwo", name: "a-1", keep: true });
  ok({ action: "badge", x: 0, y: 1000, text: "12" });
  ok({ action: "erase" });
  ok({ action: "erase", name: "a-1" });
  for (const points of [
    undefined,
    [],
    [1, 2],
    [1, 2, 3],
    [1, 2, 3, 1001],
    [1, 2, 3, -1],
    [1, 2, 3, NaN],
    [1, 2, 3, "4"],
    Array(98).fill(1),
    { length: 4 },
  ])
    bad({ action: "pen", points });
  bad({ action: "card", x: 1, y: 1, text: "x".repeat(601) });
  bad({ action: "card", x: 1, y: 1, text: "  " });
  bad({ action: "card", text: "Nowhere" });
  for (const text of ["0", "100", "1a", ""])
    bad({ action: "badge", x: 1, y: 1, text });
  bad({ action: "erase", name: 'x"] , *' });
  bad({ action: "label", x: 1, y: 1, text: "Hi", color: "url(evil)" });
  bad({ action: "label", x: 1, y: 1, text: "Hi", keep: "yes" });
});

test("no drawing ever asks for a password or a code", () => {
  for (const text of [
    "Enter your password",
    "Please type the 2FA code here",
    "What’s your PIN?",
    "Confirm the verification code",
  ])
    for (const action of ["card", "label", "box", "circle", "arrow"])
      bad({ action, x: 1, y: 1, w: 5, h: 5, x2: 90, y2: 90, text });
  ok({ action: "label", x: 1, y: 1, text: "The password settings are here" });
  ok({ action: "label", x: 1, y: 1, text: "Pinned tabs" });
});

test("only an AI that can use them hears about free drawings", () => {
  assert.equal(modelTool({}), tool);
  const own = modelTool({ draws: true }).parameters.properties.steps.items;
  for (const action of ["pen", "marker", "card", "badge", "erase"]) {
    assert(own.properties.action.enum.includes(action));
    assert(marks.includes(action), "a drawing sends no input");
    assert(
      !tool.parameters.properties.steps.items.properties.action.enum.includes(
        action,
      ),
    );
  }
  assert(own.properties.points && !tool.parameters.properties.points);
});
