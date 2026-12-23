import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
// Inter loads from JS, not from the shell CSS: an @import there is inlined by
// Tailwind before Vite sees it, so the fonts' relative url()s were never
// emitted and production served index.html in their place.
import "@fontsource-variable/inter";
import "./styles.css";
import { ShellQueryProvider, createShellQueryClient } from "@groot/shell/lib/query-client";
import { initTheme, setDefaultTheme } from "@groot/shell/lib/theme";

// Light by default, like the website; the shell's theme switcher still offers dark.
setDefaultTheme("light");
initTheme();

// The shell owns the defaults and resets the cache on every sign-in and sign-out.
const queryClient = createShellQueryClient();

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element not found");
}

createRoot(rootElement).render(
  <StrictMode>
    <ShellQueryProvider client={queryClient}>
      <App />
    </ShellQueryProvider>
  </StrictMode>,
);
