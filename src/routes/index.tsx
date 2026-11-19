import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dash Ávora — Inteligência comercial para clínicas" },
      { name: "description", content: "Dashboards comerciais para clínicas odontológicas conectados ao Pipedrive." },
      { property: "og:title", content: "Dash Ávora" },
      { property: "og:description", content: "Dashboards comerciais para clínicas odontológicas conectados ao Pipedrive." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  const { user, loading } = useAuth();
  if (loading) return <div className="min-h-screen bg-background" />;
  return <Navigate to={user ? "/dashboard" : "/login"} />;
}
