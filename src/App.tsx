import React from "react";
import { useWindowsTheme } from "./hooks/useWindowsTheme";
import { DynamicIsland } from "./components/DynamicIsland";

export function App() {
  useWindowsTheme();
  return <DynamicIsland />;
}

export default App;
