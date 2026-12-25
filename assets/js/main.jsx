import { createRoot } from "react-dom/client";
import { ModelTable } from "./components/ModelTable";
import App from "./components/TokenizerApp";

const container = document.getElementById("app");
const root = createRoot(container);
root.render(<App />);
createRoot(document.getElementById("model-table")).render(<ModelTable />);
