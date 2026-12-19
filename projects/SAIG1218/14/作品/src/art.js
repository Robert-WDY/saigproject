const lines={
 home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z M9 21v-7h6v7',
 orders:'M8 5H5v16h14V5h-3 M9 3h6v4H9z M8 12h8 M8 16h5',
 risk:'M12 2 3 6v6q1 7 9 10 8-3 9-10V6z M12 8v5 M12 16v.2',
 rules:'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15',
 reset:'M3 11a9 9 0 1 1 2 7 M3 4v7h7',
 arrow:'M4 12h16m-6-6 6 6-6 6',next:'m9 5 7 7-7 7',down:'m6 9 6 6 6-6',close:'m6 6 12 12M6 18 18 6',
 check:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3.5 3.5L17 9',
 lock:'M5 10h14v11H5z M8 10V7a4 4 0 1 1 8 0v3 M12 14v3',
 star:'m12 2 3.1 6.4 7.1 1-5.1 5 1.2 7L12 18l-6.3 3.4 1.2-7-5.1-5 7.1-1z',
 bubble:'M21 11a9 8 0 0 1-9 8l-7 2 1-4a9 8 0 1 1 15-6z M8 11h.1m4 0h.1m4 0h.1',
 food:'M3 12h18q-2 8-9 8t-9-8z M5 12q1-6 7-6t7 6M10 6V4h4v2M9 21h6',
 box:'m3 7 9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5M12 12v10M8 4.5l9 5v4',
 print:'M6 8V3h12v5 M6 17H3V8h18v9h-3M6 14h12v7H6z M16 11h1',
 loop:'M3 10V7h17l-4-4M21 14v3H4l4 4',bolt:'M14 2 4 14h7l-1 8 10-13h-7z',
 ring:'M10 5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M2 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0M18 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0M8 18h8M6 14l4-6m4 0 4 6',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',
 time:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
 user:'M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21v-2a8 6 0 1 1 16 0v2',
};
function icon(key,w=19,solid=false){
 return `<svg aria-hidden="true" width="${w}" height="${w}" viewBox="0 0 24 24" fill="${solid?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${lines[key]}"/></svg>`;
}
const logo=`<svg width="42" height="42" viewBox="0 0 46 46" aria-hidden="true"><rect width="46" height="46" rx="15" fill="#6557ed"/><path d="M6 26C7 11 25 6 31 19Q34 26 39 21Q42 27 36 30Q35 38 28 36L29 31C22 34 10 35 6 26" fill="white"/><path d="M6 25Q16 34 27 25Q23 34 13 32Z" fill="#a3edff"/><circle cx="16" cy="21" r="2.2" fill="#373068"/><path d="M27 12Q27 7 32 6Q32 11 27 12M31 14Q35 10 38 13Q36 16 31 14" fill="#b7fbf6"/></svg>`;
const scene=`<svg class="scene" viewBox="0 0 620 264" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
<defs>
 <linearGradient id="belly" x1="0" y1="0" x2=".35" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#d6eaff"/></linearGradient>
 <linearGradient id="back" x1=".2" y1=".1" x2=".8" y2=".9"><stop stop-color="#a9f1ff"/><stop offset=".45" stop-color="#76baff"/><stop offset="1" stop-color="#6571ed"/></linearGradient>
 <linearGradient id="glow"><stop stop-color="white" stop-opacity="0"/><stop offset="1" stop-color="white" stop-opacity=".26"/></linearGradient>
 <path id="spark" d="M0-11Q1-1 9 0Q1 1 0 11Q-1 1-9 0Q-1-1 0-11"/>
</defs>
<circle cx="483" cy="178" r="166" fill="url(#glow)" opacity=".55"/>
<circle cx="483" cy="178" r="131" fill="url(#glow)" opacity=".53"/>
<g fill="#e8eaff" opacity=".45"><path d="M536 101q5-12 17-9c5-28 40-32 48-8q17-4 24 17Z"/><path d="M284 144q7-10 18-9q6-21 26-9q10-4 16 6q11 0 13 12Z"/></g>
<g fill="none" stroke="#e3dfff" opacity=".5" stroke-width="2"><path d="M459 187H627m-99 0v-50h14v50m-14-42h14m-14 11h14M463 182q38-1 65-45m14 0q31 43 85 44M501 166v21m12-30v30m43-32v32m12-23v23m14-16v16m14-12v12"/></g>
<path d="M230 225Q316 171 437 198T630 171V270H160Z" fill="#b6bbff" opacity=".58"/>
<path d="M0 231C116 271 270 163 432 210Q537 230 624 193V264H0" fill="#918cfc" opacity=".64"/>
<path d="M85 264C245 246 266 176 465 230Q536 249 631 212V270" fill="#6762ec"/>
<path d="M168 265Q311 216 430 242T635 221V269" fill="#574cd9" opacity=".7"/>
<g fill="#ffea98"><use href="#spark" x="332" y="79"/><use href="#spark" x="518" y="116"/><use href="#spark" transform="translate(493 40) scale(.6)"/></g>
<g fill="#e3f8ff"><use href="#spark" transform="translate(298 164) scale(.63)"/><use href="#spark" x="570" y="44"/><circle cx="362" cy="36" r="3"/><circle cx="540" cy="71" r="2.5"/><circle cx="282" cy="98" r="3"/></g>
<g transform="translate(338 52) rotate(-9 100 70)">
<path fill="#5ca1fc" d="M68 106Q43 133 31 109L35 84Z"/>
<path fill="url(#back)" d="M9 63C8 19 56-5 102 13C150 32 137 95 178 109Q174 84 204 78Q211 110 188 116Q208 121 205 146Q178 145 173 126C124 119 96 155 42 116Q-1 87 9 63"/>
<path fill="url(#belly)" d="M8 65C13 89 67 108 100 75Q130 96 170 125C139 121 112 139 70 128C34 120 3 90 8 65"/>
<path fill="none" stroke="#d4faff" stroke-linecap="round" stroke-width="5" d="M28 34Q49 10 79 15"/>
<path d="M9 68q11 23 34 12" stroke="#30386c" stroke-width="3" stroke-linecap="round" fill="none"/>
<ellipse cx="56" cy="60" rx="7.7" ry="9" fill="#222958"/><circle cx="54" cy="57" r="2.8" fill="white"/>
<ellipse cx="66" cy="76" rx="10" ry="5.5" fill="#ffa4ac"/>
<path d="M91 85C124 77 140 96 135 115Q114 120 91 85" fill="url(#back)"/>
</g>
<path fill="#bdffff" d="M396 47q-21-18-13-22q12-4 13 22M402 45q1-21 13-15q4 6-13 15M508 221q30-36 46-19q-1 9-46 19M493 218q10-33 22-26q6 8-22 26"/>
<g fill="none" stroke="#d5fdff" stroke-linecap="round"><path d="M328 218q55-7 117 8m42 6q61 7 108-8" stroke-width="3"/><path d="M370 235l30 3m130 7 29-2" stroke-width="2"/><circle cx="330" cy="182" r="6"/><circle cx="562" cy="184" r="4"/></g></svg>`;
