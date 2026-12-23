import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useEffect, type ReactNode } from "react";
import { NuqsAdapter } from "nuqs/adapters/react-router";
import {
  CircleDot,
  FolderGit2,
  MessageSquareText,
  Settings as SettingsIcon,
  ShieldCheck,
} from "lucide-react";
import { useAuthStore } from "@groot/shell/store/auth";
import { ProtectedRoute } from "@groot/shell/components/ProtectedRoute";
import { Layout } from "@groot/shell/components/Layout";
import {
  type NavDestination,
  type ShellConfig,
  ShellProvider,
} from "@groot/shell/lib/shell-config";
import { Login } from "@groot/shell/pages/auth/Login";
import { Setup } from "@groot/shell/pages/auth/Setup";
import { GrootUIProvider } from "@groot/ui/provider";
import { BeeMark } from "./components/BeeMark";
import { ProjectInbox } from "./pages/ProjectInbox";
import { Projects } from "./pages/Projects";
import { AppSettings } from "./pages/AppSettings";

/**
 * Every page that has a place in the navigation, declared once: each entry
 * becomes a route and a sidebar (`primary`), account-menu and ⌘K entry.
 */
const PAGES: Array<NavDestination & { element: ReactNode; path?: string }> = [
  { label: "Projects", icon: FolderGit2, to: "/projects", primary: true, element: <Projects /> },
  {
    label: "Settings",
    icon: SettingsIcon,
    to: "/settings",
    // A splat route: each settings section has its own URL (`/settings/github`).
    path: "/settings/*",
    fullPage: true,
    element: <AppSettings />,
  },
];

const SHELL_CONFIG: ShellConfig = {
  brand: { label: "FeedbackBee", icon: BeeMark, to: "/projects" },
  nav: PAGES,
  login: {
    tagline: "Feedback that lands in GitHub.",
    description:
      "A feedback widget for your site and your Android, iOS, macOS and React Native apps. Every report, with screenshots, replays and voice notes, becomes a GitHub issue.",
    features: [
      {
        icon: MessageSquareText,
        title: "One widget",
        desc: "A script tag on the web, a native SDK on every other platform.",
      },
      {
        icon: CircleDot,
        title: "Issues, not inboxes",
        desc: "Reports are filed in the repo you choose.",
      },
      {
        icon: ShieldCheck,
        title: "Private by default",
        desc: "Reporter details never reach GitHub.",
      },
    ],
  },
};

function App() {
  const checkAuth = useAuthStore((state) => state.checkAuth);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  return (
    // Mounted at /app; the website (site/) owns everything else.
    <BrowserRouter basename="/app">
      <NuqsAdapter>
        <GrootUIProvider>
          <ShellProvider config={SHELL_CONFIG}>
            <Routes>
              <Route path="/login" element={<Login />} />
              {/* Login sends a deployment without users here. */}
              <Route path="/setup" element={<Setup />} />
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <Layout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<Navigate to="/projects" replace />} />
                {PAGES.map((page) => (
                  <Route key={page.to} path={page.path ?? page.to} element={page.element} />
                ))}
                <Route path="projects/:slug" element={<ProjectInbox />} />
              </Route>
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ShellProvider>
        </GrootUIProvider>
      </NuqsAdapter>
    </BrowserRouter>
  );
}

export default App;
