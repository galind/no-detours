import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { cp, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import manifest from "../dist/manifest.json" with { type: "json" };

export async function until(check, description) {
  for (let i = 0; i < 80; i++) {
    if (await check()) return;
    await delay(50);
  }
  assert.fail(description);
}

async function fixture(t, temp, html, background, site, version) {
  const server = createServer((_req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(html);
  });
  t.after(() => server.close());
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  const extension = join(temp, "addon");
  await cp("dist", extension, { recursive: true });
  // Only the test copy can run on loopback and open its popup in a separate tab.
  const testManifest = structuredClone(manifest);
  testManifest.version = version;
  const script = testManifest.content_scripts.find((entry) => entry.js.includes(`${site}.js`));
  script.matches.push("http://127.0.0.1/*");
  if (script.exclude_matches) {
    script.exclude_matches.push(
      ...script.exclude_matches.map((pattern) =>
        pattern.replace(new URL(pattern).origin, "http://127.0.0.1"),
      ),
    );
  }
  testManifest.background = { scripts: ["test.js"] };
  await writeFile(
    join(extension, "test.js"),
    `browser.tabs.create({url:browser.runtime.getURL("popup.html"),active:${background}});`,
  );
  await writeFile(join(extension, "manifest.json"), JSON.stringify(testManifest));
  return { origin, extension };
}

// Use Firefox's native WebDriver BiDi endpoint with a disposable profile.
export async function firefox(
  t,
  html,
  {
    dark = false,
    background = false,
    site = "x",
    stock = false,
    fixtureVersion = manifest.version,
  } = {},
) {
  const temp = await mkdtemp(join(tmpdir(), "no-detours-"));
  let child;
  let socket;
  t.after(async () => {
    socket?.close();
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      const ended = once(child, "exit");
      child.kill();
      await ended;
    }
    await rm(temp, { recursive: true, force: true, maxRetries: 3 });
  });
  const local = html !== undefined;
  const { origin, extension } = local
    ? await fixture(t, temp, html, background, site, fixtureVersion)
    : { extension: join(process.cwd(), "dist") };
  await writeFile(
    join(temp, "user.js"),
    `
    user_pref("layout.css.prefers-color-scheme.content-override", ${dark ? 0 : 1});
    user_pref("browser.shell.checkDefaultBrowser", false);
    user_pref("media.volume_scale", "0.0");
  `,
  );
  const binary =
    process.env.FIREFOX_BIN ||
    (process.platform === "darwin"
      ? "/Applications/Firefox.app/Contents/MacOS/firefox"
      : "firefox");
  const env = { ...process.env, MOZ_HEADLESS: "1" };
  // Only local fixtures need privileged access to the popup document.
  if (local) env.MOZ_REMOTE_ALLOW_SYSTEM_ACCESS = "1";
  // On macOS, launching a temporary app through /var instead of /private/var
  // can prevent Firefox's sandboxed media process from starting.
  child = spawn(
    process.platform === "darwin" && binary.includes("/") ? await realpath(binary) : binary,
    ["-headless", "-no-remote", "-profile", temp, "--remote-debugging-port", "0", "about:blank"],
    { env },
  );
  await once(child, "spawn");
  for await (const line of createInterface({ input: child.stderr })) {
    const url = line.match(/WebDriver BiDi listening on (ws:\/\/\S+)/)?.[1];
    if (!url) continue;
    socket = new WebSocket(`${url}/session`);
    await once(socket, "open");
    break;
  }
  if (!socket) throw new Error("Firefox did not start");

  // Commands are sent serially, with no subscriptions to background events.
  let id = 0;
  async function send(method, params = {}) {
    socket.send(JSON.stringify({ id: ++id, method, params }));
    const [event] = await once(socket, "message", { signal: AbortSignal.timeout(10000) });
    const reply = JSON.parse(event.data);
    if (reply.id !== id || reply.type !== "success") throw new Error(`${method}: ${reply.message}`);
    return reply.result;
  }
  const { capabilities } = await send("session.new", { capabilities: {} });
  t.diagnostic(`Firefox ${capabilities.browserVersion}`);
  const {
    contexts: [{ context: page }],
  } = await send("browsingContext.getTree");
  if (local || !stock)
    await send("webExtension.install", { extensionData: { type: "path", path: extension } });
  function navigate(context, url) {
    return send("browsingContext.navigate", { context, url, wait: "complete" });
  }
  async function evaluate(context, expression) {
    const reply = await send("script.evaluate", {
      expression,
      target: { context },
      awaitPromise: true,
    });
    if (reply.type === "exception") throw new Error(reply.exceptionDetails.text);
    return reply.result.value;
  }
  const press = (context, value) =>
    send("input.performActions", {
      context,
      actions: [
        {
          type: "key",
          id: "keyboard",
          actions: [
            { type: "keyDown", value },
            { type: "keyUp", value },
          ],
        },
      ],
    });
  const session = { page, send, evaluate, navigate, press };
  if (!local) return session;
  let popup;
  await until(async () => {
    const { contexts } = await send("browsingContext.getTree");
    popup = contexts.find((ctx) => ctx.url.endsWith("/popup.html"))?.context;
    return popup;
  }, "Firefox did not open popup");
  const panel = (expression) => evaluate(popup, expression);
  const openPopup = () => send("browsingContext.reload", { context: popup, wait: "complete" });
  await navigate(page, site === "x" ? `${origin}/home` : `${origin}/`);

  function tab(context) {
    const run = (expression) => evaluate(context, expression);
    const key = (value) => press(context, value);
    const resize = (width, height = 900) =>
      send("browsingContext.setViewport", { context, viewport: { width, height } });
    const visible = (id) =>
      run(
        `document.getElementById(${JSON.stringify(id)})?.checkVisibility({visibilityProperty:true,opacityProperty:true})`,
      );
    async function shown(expected, ...ids) {
      for (const id of ids) assert.equal(await visible(id), expected, id);
    }
    return { run, key, resize, visible, shown };
  }
  return { ...session, tab, popup, panel, openPopup, origin };
}

// A select exposes its value through change. Only interact with usable, visible menus.
export function chooseSetting(id, value) {
  return `(() => {
    const field = document.getElementById(${JSON.stringify(id)});
    if (!field.checkVisibility() || field.matches(":disabled")) throw new Error("Inactive menu " + field.id);
    field.value = ${JSON.stringify(String(value))};
    if (field.selectedIndex < 0) throw new Error("Missing option " + field.id);
    field.dispatchEvent(new Event("change",{bubbles:true}));
  })()`;
}
