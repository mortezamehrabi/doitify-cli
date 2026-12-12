import { emitKeypressEvents } from "node:readline";
import { createInterface } from "node:readline/promises";

export async function askText(prompt) {
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return await terminal.question(`\n${prompt}`);
  } finally {
    terminal.close();
  }
}

export async function selectOption(prompt, options, initial = 0) {
  const input = process.stdin;
  const output = process.stdout;
  const wasRaw = input.isRaw;
  let selected = initial;
  const visible = Math.min(options.length, 8, Math.max(1, (output.rows || 24) - 3));
  let offset = Math.max(0, selected - visible + 1);
  emitKeypressEvents(input);
  output.write(`\n${prompt} (↑/↓, Enter)\n`);
  const render = () => {
    for (let index = offset; index < offset + visible; index++) {
      output.clearLine(0);
      const label = options[index].label.slice(0, Math.max(1, (output.columns || 80) - 4));
      output.write(`${index === selected ? "❯" : " "} ${label}\n`);
    }
  };
  render();
  try {
    input.setRawMode(true);
    input.resume();
    return await new Promise((resolve, reject) => {
      function onKey(_text, key) {
        if (key?.name === "return" || key?.name === "enter") {
          input.off("keypress", onKey);
          resolve(options[selected].value);
        } else if (key?.name === "escape" || (key?.ctrl && key.name === "c")) {
          input.off("keypress", onKey);
          reject(new Error("Setup selection cancelled."));
        } else if (key?.name === "up" || key?.name === "down") {
          selected = (selected + (key.name === "up" ? -1 : 1) + options.length) % options.length;
          if (selected < offset) offset = selected;
          if (selected >= offset + visible) offset = selected - visible + 1;
          output.moveCursor(0, -visible);
          render();
        }
      }
      input.on("keypress", onKey);
    });
  } finally {
    input.setRawMode(wasRaw);
    input.pause();
  }
}
