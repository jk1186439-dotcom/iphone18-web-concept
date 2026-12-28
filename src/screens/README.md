Screens are rendered by src/app.ts (shell orchestration) using the registry in src/shell/registry.ts; each screen id maps to a render function with mount cleanup for timers/RAF.
