"use strict";
const paths = {
  home: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z",
  order: "M9 5H6a2 2 0 0 0-2 2v13a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V7a2 2 0 0 0-2-2h-3M9 3h6v4H9zM8 12h8M8 16h6",
  shield: "M12 2 3.5 5.5V11c0 5.5 4 9 8.5 11 4.5-2 8.5-5.5 8.5-11V5.5L12 2Zm-4 9 3 3 5-5",
  book: "M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15M6 9l2 .5M6 13l2 .5",
  mesh: "M12 8a3 3 0 1 0-.001-6A3 3 0 0 0 12 8ZM5 21a3 3 0 1 0-.001-6A3 3 0 0 0 5 21Zm14 0a3 3 0 1 0-.001-6A3 3 0 0 0 19 21ZM10 8l-4 7m8-7 4 7M8 18h8",
  switch: "M3 8h17l-4-4m5 12H4l4 4",
  next: "m9 6 6 6-6 6",
  back: "M20 12H4m7 7-7-7 7-7",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  down: "m6 9 6 6 6-6",
  up: "m6 15 6-6 6 6",
  more: "M4 12h.1M12 12h.1M20 12h.1",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 7v5l3 2",
  pin: "M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0Zm-4.5 0a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z",
  coin: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-4v8m-4-4h8",
  wallet: "M21 10V8H4a2 2 0 0 1 0-4h14v4M2 6v12a2 2 0 0 0 2 2h17v-4M22 12h-5a2 2 0 0 0 0 4h5Z",
  rice: "M3 11h18a9 9 0 0 1-18 0Zm1-1a4 4 0 0 1 4-4 4.5 4.5 0 0 1 8-1 5 5 0 0 1 4 5M8 20v1h8v-1M13 10l7-7",
  rain: "M2 13a10 10 0 0 1 20 0H2ZM12 3V1m0 12v5a3 3 0 0 0 6 0M7 13Q8 4 12 3q4 1 5 10",
  bag: "M4 7h16l1 14H3ZM8 10V6a4 4 0 0 1 8 0v4",
  lock: "M5 10h14v11H5Zm3 0V7a4 4 0 0 1 8 0v3m-4 5v2",
  check: "m4 12 5 5L20 6",
  close: "M6 6l12 12M6 18 18 6",
  send: "M3 4l18 8-18 8 3-8-3-8Zm3 8h8",
  bell: "M4 18h16c-2-2-2-6-2-9a6 6 0 0 0-12 0c0 3 0 7-2 9ZM10 21q2 2 4 0",
  plus: "M12 5v14M5 12h14",
  help: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM9 9a3 3 0 0 1 6 0c0 2-3 2-3 5m0 3h.01",
  edit: "m4 15 12-12 5 5L9 20l-6 1Zm10-10 5 5",
  scan: "M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5M3 12h18",
  copy: "M8 8h12v13H8zM4 16H3V3h12v1",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  settings: "M4 7h4m4 0h8M4 17h9m4 0h3M12 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm5 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  bot: "M4 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM12 7V3m-2 0h4M8 12v2m8-2v2m-5 3h2",
  human: "M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-12 14v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2Z",
  chat: "M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 4V6a2 2 0 0 1 1-2Zm3 7h.1m4.9 0h.1m4.9 0h.1",
  code: "m7 7-5 5 5 5m10-10 5 5-5 5M14 4l-4 16",
  star: "m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z",
  refresh: "M3 11a9 9 0 0 1 16-5l2 3m0-6v6h-6m6 4a9 9 0 0 1-16 5l-2-3m0 6v-6h6",
  flag: "M5 22V3q3-2 7 0t7 0v11q-3 2-7 0t-7 0",
  heart: "M12 21 3 12C-2 5 7-1 12 6 17-1 26 5 21 12Z",
};
function icon(name, size = 18) {
  return (
    '<svg aria-hidden="true" width="' +
    size +
    '" height="' +
    size +
    '" class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="' +
    paths[name] +
    '"/></svg>'
  );
}
