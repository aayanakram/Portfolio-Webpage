/*
 * Runs before the first paint, so that the page never shows the wrong mode or
 * the words that wait for the opening. Dark is the default; light is used once
 * the visitor has picked it. The opening is for those who come to the front of
 * the site and have not been anywhere on it for twelve hours.
 *
 * The words and the still pictures wait for the page's code. If one of its
 * files does not arrive, or it has not started after ten seconds (the slides
 * mark the page with data-deck when it has), they show without it. Only the
 * site's own files count: Cloudflare adds a script that the browser blocks.
 */
export const firstScript = `{const r=document.documentElement,now=Date.now();let away=true;r.dataset.stage="wait";try{away=now-localStorage.getItem("visited")>=432e5;localStorage.setItem("visited",now);if(localStorage.getItem("theme")==="light"){r.dataset.theme="light";document.querySelector('meta[name="theme-color"]').content="#e9ecf1"}}catch{}if(location.pathname==="/"&&!location.host.startsWith("city.")){if(away&&!location.hash)r.dataset.view="ring";const plain=()=>{if(!("deck"in r.dataset)){r.dataset.stage="off";if(r.dataset.view)r.dataset.view="in"}};addEventListener("error",e=>{if(e.target&&e.target.tagName==="SCRIPT"&&e.target.src.startsWith(location.origin+"/_next/static/"))plain()},true);setTimeout(plain,1e4)}}`;
