import { createBrowserRouter, Outlet } from "react-router";
import { TelaInicial } from "./components/TelaInicial";
import { TelaDescoberta } from "./components/TelaDescoberta";
import { NotificationProvider } from "./components/NotificationProvider";
import { ErrorBoundary } from "./components/ErrorBoundary";

function RootLayout() {
  return (
    <ErrorBoundary>
      <NotificationProvider>
        <Outlet />
      </NotificationProvider>
    </ErrorBoundary>
  );
}

export const router = createBrowserRouter(
  [
    {
      Component: RootLayout,
      children: [
        { path: "/", Component: TelaInicial },
        { path: "/register", lazy: () => import("./components/TelaRegisto").then((m) => ({ Component: m.TelaRegisto })) },
        { path: "/profile", lazy: () => import("./components/TelaPerfil").then((m) => ({ Component: m.TelaPerfil })) },
        { path: "/discover", Component: TelaDescoberta },
        { path: "/chat", lazy: () => import("./components/TelaChat").then((m) => ({ Component: m.TelaChat })) },
        { path: "/contacts", lazy: () => import("./components/TelaContactos").then((m) => ({ Component: m.TelaContactos })) },
        { path: "/calls", lazy: () => import("./components/TelaChamadas").then((m) => ({ Component: m.TelaChamadas })) },
        { path: "/likes", lazy: () => import("./components/TelaLikes").then((m) => ({ Component: m.TelaLikes })) },
        { path: "/top-picks", lazy: () => import("./components/TelaTopPicks").then((m) => ({ Component: m.TelaTopPicks })) },
        { path: "/settings", lazy: () => import("./components/TelaConfiguracoes").then((m) => ({ Component: m.TelaConfiguracoes })) },
        { path: "/admin", lazy: () => import("./components/TelaAdmin").then((m) => ({ Component: m.TelaAdmin })) },
        { path: "/search", lazy: () => import("./components/TelaPesquisa").then((m) => ({ Component: m.TelaPesquisa })) },
        { path: "*", lazy: () => import("./components/TelaNaoEncontrada").then((m) => ({ Component: m.TelaNaoEncontrada })) },
        { path: "/friends", lazy: () => import("./components/TelaAmigos").then((m) => ({ Component: m.TelaAmigos })) },
      ],
    },
  ],
  { basename: "/" }
);
