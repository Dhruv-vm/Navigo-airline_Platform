const KEY = "navigo:theme"

/** Runs in <head> before the first paint, so the page never flashes the wrong theme. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem("${KEY}");if(t!=="dark"&&t!=="light")t="light";var d=document.documentElement;d.dataset.theme=t;d.style.colorScheme=t}catch(e){}`
