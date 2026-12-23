export const baseStyles = `:root{color-scheme:light dark;font:14px/1.4 system-ui,sans-serif;--ink:#202027;--muted:#64646d;--line:#e4e4e7;--paper:#fff}
@media(prefers-color-scheme:dark){:root{--ink:#f6f6f8;--muted:#bbbcc6;--line:#42424a;--paper:#242428}}
*{box-sizing:border-box}
body{margin:0;color:var(--ink);background:var(--paper)}
`
export const footerStyles = `footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 18px;border-top:1px solid var(--line)}
#brand{display:flex;gap:9px;align-items:center;min-width:0}
#brand>svg{flex:none}
#brand strong{display:block;font-size:15px;font-weight:650;letter-spacing:-.02em}
#status{display:block;font-size:12px;line-height:1.5;color:var(--muted);font-variant-numeric:tabular-nums}
#actions{display:flex;align-items:center;gap:8px}
#actions button{display:inline-flex;align-items:center;justify-content:center;gap:8px;flex:none;border:0;border-radius:10px;background:var(--ink);color:var(--paper);min-height:42px;padding:10px 16px;font:600 14px/1.25 system-ui,sans-serif;cursor:pointer}
#actions button:hover{opacity:.86}
#actions button:focus-visible{outline:2px solid #1683b3;outline-offset:3px}
#actions button:disabled{opacity:.5;cursor:default}
#actions [hidden]{display:none}
#actions:has(#open:not([hidden])) #download{background:transparent;color:var(--ink);border:1px solid var(--line)}
`
export const brandMark = `<div id="brand"><svg width="32" height="22" viewBox="0 0 89 39" fill="currentColor" aria-hidden="true"><path d="M0 0h11v39H0zm78 0h11v39H78zM0 39 33 0h14L14 39zm22 0L55 0h14L36 39zm22 0L77 0h12L58 39z"/></svg>
`
