import { Outlet, ScrollRestoration } from "react-router";
import { NuqsAdapter } from "nuqs/adapters/react-router/v7";

export function RootLayout() {
  return (
    // Inside the router: the adapter reads and writes the URL through React Router
    <NuqsAdapter>
      <Outlet />
      <ScrollRestoration />
    </NuqsAdapter>
  );
}
