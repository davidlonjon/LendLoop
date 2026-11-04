// Shared by the server layout and lib/theme.ts. A "use client" module can't
// hand a plain string to a server component, so these live here.

export const THEME_KEY = "theme";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

/**
 * Runs in <head> before the first paint (app/layout.tsx), so the page never
 * flashes the wrong theme. Kept in step with applyTheme in lib/theme.ts.
 */
export const themeScript = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");var d=t==="dark"||(t!=="light"&&matchMedia("${DARK_QUERY}").matches);document.documentElement.classList.toggle("dark",d);document.documentElement.style.colorScheme=d?"dark":"light"}catch(e){}})()`;
