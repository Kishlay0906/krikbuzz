import { createRoot } from "react-dom/client";

const root = document.getElementById("root");

if (!root) {
  throw new Error("Missing #root in index.html");
}

createRoot(root).render(
  <main>
    <h1>Krikbuzz Live</h1>
    <p>Match centre setup complete.</p>
  </main>
);
