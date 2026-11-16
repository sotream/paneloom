import { Screen } from "../ui/index.js";

export function NotFound() {
  return (
    <Screen title="Page not found">
      <p>
        <a href="#/dashboards">Go to Dashboards</a>
      </p>
    </Screen>
  );
}
