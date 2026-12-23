import { createFileRoute, redirect } from "@tanstack/react-router";

// People type /index out of habit; the panel lives at /.
export const Route = createFileRoute("/index")({
  beforeLoad: () => {
    throw redirect({ to: "/", replace: true });
  },
});
