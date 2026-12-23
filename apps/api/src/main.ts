import { createApp } from "./create-app.ts";
import { config } from "./config.ts";

const app = await createApp();
app.enableShutdownHooks();
await app.listen(config.port);
