const paths = {
  cabin: 'M3 20h18M5 20v-9l7-7 7 7v9M9 20v-6h6v6M4 12l8-8 8 8',
  calendar: 'M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Zm2-2v4m10-4v4M3 10h18M8 15h2m4 0h2',
  people: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 10v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  person: 'M20 21v-2a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v2m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Zm-8 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  table: 'M4 3v5a3 3 0 0 0 6 0V3M7 3v18M20 3c-3 0-5 3-5 7v3h5m0-10v18',
  basket: 'M3 10h18l-2 10H5L3 10Zm3 0 4-6m8 6-4-6m-5 9v4m6-4v4',
  camera: 'M8 6l2-3h4l2 3h3a2 2 0 0 1 2 2v11H3V8a2 2 0 0 1 2-2h3Zm4 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  next: 'M4 12h15m-6-6 6 6-6 6',
  back: 'M20 12H5m6-6-6 6 6 6',
  close: 'm6 6 12 12M18 6 6 18',
  expand: 'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5',
  form: 'M7 5H4v16h16V5h-3M9 3h6v4H9zM8 11h8m-8 5h8',
  photos: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm-2 14 5-5 4 4 3-3 6 6M8 8h.01',
  tasks: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  shield: 'M12 22s7-4 7-10V5l-7-3-7 3v7c0 6 7 10 7 10Zm-3-10 2 2 4-4',
  clock: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Zm-10-5v5l4 2',
  check: 'm5 12 4 4L19 6',
  edit: 'm14 6 4 4M4 20l1-5L16 4a3 3 0 0 1 4 4L9 19l-5 1Z',
  logout: 'M10 20H4V4h6m4 4 4 4-4 4m-6-4h12',
  alert: 'M12 9v4m0 4h.01M11 4a1 1 0 0 1 2 0l9 15a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1L11 4Z',
  spark: 'M12 2v5m0 10v5M2 12h5m10 0h5M5 5l3 3m8 8 3 3m0-14-3 3m-8 8-3 3',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22V5.5Zm0 14.5a2 2 0 0 1 2-2h14',
  gift: 'M20 12v8H4v-8M2 7h20v5H2V7Zm10 0v13m0-13H8.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7Zm0 0h3.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7Z',
  wallet: 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Zm13 5h5v3h-5a1.5 1.5 0 0 1 0-3Z',
  flame: 'M12 3c2.5 3 5 5.5 5 9a5 5 0 1 1-10 0c0-2 1-4 2.2-5.5.3 1.4 1.2 2.2 2.3 2.5C11 6.8 11.2 4.8 12 3Z',
  box: 'M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9ZM3 7.5 12 12l9-4.5M12 12v9',
  wrench: 'M14.7 6.3a4 4 0 0 0-5.4 5.4l-5.6 5.6a1.5 1.5 0 1 0 2.1 2.1l5.6-5.6a4 4 0 0 0 5.4-5.4l-2.2 2.2-2.1-2.1 2.2-2.2Z',
  chat: 'M21 12a8 8 0 0 1-11.7 7.1L4 20l1.1-4.8A8 8 0 1 1 21 12Z',
  bell: 'M6 10a6 6 0 1 1 12 0c0 5 2 6.5 2 6.5H4s2-1.5 2-6.5Zm4.5 9a1.5 1.5 0 0 0 3 0',
  scale: 'M12 3v18M5 7h14M6 7 3 13a3 3 0 0 0 6 0L6 7Zm12 0-3 6a3 3 0 0 0 6 0l-3-6ZM8 21h8',
  download: 'M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2',
  search: 'M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16Zm10 2-4.3-4.3',
  refresh: 'M20 11a8 8 0 1 0-2 5.3M20 4v7h-7'
};

export function icon(name) {
  if (!Object.hasOwn(paths, name)) return '';
  return `<svg aria-hidden="true" focusable="false" class="t27-icon" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/></svg>`;
}

export function loadingMark() {
  return `<span aria-hidden="true" class="t27-load-mark">${icon('cabin')}</span>`;
}
