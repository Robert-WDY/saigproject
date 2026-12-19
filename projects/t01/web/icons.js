/* 同一套线条图标，全在本机绘制。 */
const strokes = {
  bell:'M4 17h16l-2-3V9a6 6 0 0 0-12 0v5zM10 20q2 3 4 0M12 2v1',
  patrol:'M12 22S4 16 4 9a8 8 0 1 1 16 0c0 7-8 13-8 13zM9 9l2 2 4-4',
  hotline:'M4 14V10a8 8 0 1 1 16 0v7q0 4-5 4h-3M4 11h4v6H4zM16 11h4v6h-4z',
  sensor:'M3 9a13 13 0 0 1 18 0M6 12a9 9 0 0 1 12 0M9 15a4 4 0 0 1 6 0M11 19a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
  phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2zM10 5h4m-3 14h2',
  layout:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  book:'M5 20a2 2 0 0 1 2-2h13V3H7a2 2 0 0 0-2 2v15a2 2 0 0 0 2 2h13M9 8h7m-7 4h5',
  report:'M4 3h11l5 5v13H4zM14 3v6h6M8 17v-4m4 4v-6m4 6v-2',
  plus:'M12 5v14M5 12h14',minus:'M5 12h14',
  settings:'m9 3 .5-1h5l.5 2 2 1 2-.5 2.5 4-1.5 1.6v3.8l1.5 1.6-2.5 4-2-.5-2 1-.5 2h-5L9 20l-2-1-2 .5-2.5-4L4 14v-4L2.5 8.5l2.5-4 2 .5 2-1z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
  filter:'M3 6h4m4 0h10M3 17h10m4 0h4M7 4v5h4V4zm6 11v5h4v-5z',
  expand:'M3 9V3h6m6 0h6v6m0 6v6h-6M9 21H3v-6',
  shrink:'M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6',
  locate:'M20 12a8 8 0 1 0-16 0 8 8 0 0 0 16 0M12 1v4m0 14v4M1 12h4m14 0h4m-9 0a2 2 0 1 0-4 0 2 2 0 1 0 4 0',
  prev:'m15 6-6 6 6 6', next:'m9 6 6 6-6 6',down:'m6 9 6 6 6-6',
  shield:'m12 2 8 3v6c0 5-3 8-8 11-5-3-8-6-8-11V5z M8.5 12l2.4 2.5 4.8-5',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  search:'M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 1 0 15 0m-2 5.5 5 5',
  copy:'M9 8h12v13H9zM15 5V3H3v13h3',print:'M6 8V3h12v5M6 17H2V8h20v9h-4M6 14h12v7H6zm11-3h1',
  list:'M4 5h1m4 0h12M4 12h1m4 0h12M4 19h1m4 0h12',
  map:'m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6-12v15',
  scan:'M3 8V4h5m8 0h5v4m0 8v4h-5m-8 0H3v-4m4-4 3 3 7-7',
  x:'m6 6 12 12M18 6 6 18',check:'m4 12 5 5L20 6',
  inbox:'m3 14 3-10h12l3 10v6H3zM3 14h5l1 2h6l1-2h5',
  pending:'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0m-9-5v5l3 2',
  confirmed:'m3 6 9-3 9 3v5q0 7-9 11-9-4-9-11zM8 12l3 3 5-6',
  resolved:'M21 12a9 9 0 1 1-6-8.5M8 11l4 4 9-10',
  false:'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0M6 6l12 12',
  pin:'M19.5 10c0 5-7.5 12-7.5 12s-7.5-7-7.5-12a7.5 7.5 0 0 1 15 0zm-5 0a2.5 2.5 0 1 0-5 0 2.5 2.5 0 1 0 5 0',
  camera:'M3 6h11v12H3zM14 10l7-4v12l-7-4z',
  person:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
  photo:'M3 4h18v16H3zM3 17l6-6 5 5 3-3 4 4M16 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0',
  history:'M4 11a8.5 8.5 0 1 1 1 6M3 5v6h6m3-3v5l3 1',
  reopen:'M4 11h10a6 6 0 0 1 0 12m-5-7-5-5 5-5',
  arrow:'M4 12h16m-6-6 6 6-6 6',
  file:'M5 3h10l4 4v14H5zM9 12h6m-6 4h4',
  note:'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5',
  info:'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0M12 11v5m0-9v.5'
}
function icon(name,size=18){
  return '<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+strokes[name]+'"/></svg>'
}
document.querySelectorAll('i[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon))

