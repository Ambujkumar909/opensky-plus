const signs = { waiting: "II", paused: "II", error: "!", done: "✓" };
sky.on("ui", (name, data) => {
  if (name !== "buddy") return;
  const get = (id) => document.getElementById(id);
  get("buddy").className = data.state + (data.flip ? " flip" : "");
  get("sign").textContent = signs[data.state] || "";
  get("word").textContent = data.word;
  get("word").hidden = !data.word;
});
