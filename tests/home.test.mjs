import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { firefox, until } from "./firefox.mjs";

const html = await readFile(new URL("fixture.html", import.meta.url), "utf8");

test("Home automation and real keyboard input", { timeout: 45000 }, async (t) => {
  const { evaluate, page, send, navigate, origin, popup } = await firefox(t, html);
  await send("browsingContext.setViewport", {
    context: page,
    viewport: { width: 1440, height: 900 },
  });
  const x = (e) => evaluate(page, e);
  const panel = (e) => evaluate(popup, e);
  const focused = () => x("document.activeElement.id || document.activeElement.tagName");
  const closed = () =>
    until(() => x('document.documentElement.dataset.closed==="true"'), "Sort menu dismissed");
  const press = async (value) =>
    send("input.performActions", {
      context: page,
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
  const restart = async (setup = "") => {
    await navigate(page, `${origin}/example`);
    await x(`${setup}
      history.pushState(null,"","/home");document.querySelector("header").append(" ");`);
  };
  const slowMenu = `document.addEventListener("keydown",event=>{
      if(event.key!=="ArrowDown")return;
      event.stopImmediatePropagation();
      document.body.insertAdjacentHTML("beforeend",'<div role="menu" aria-labelledby="follow"></div>');
    },{capture:true,once:true});`;
  const pending = () =>
    until(() => x('!!document.querySelector("[data-nd-sort-menu]")'), "Pending sort menu");
  await t.test(
    "Following stays selected but releases focus after the delayed menu close",
    async () => {
      await closed();
      assert.equal(await x('document.querySelector("#follow").ariaSelected'), "true");
      assert.equal(await x("document.documentElement.dataset.order"), "Recent");
      await delay(450);
      assert.equal(await focused(), "BODY");
    },
  );

  await t.test("an already checked Recent also returns focus to the page", async () => {
    await restart('document.documentElement.dataset.order="Recent";');
    await closed();
    await delay(450);
    assert.equal(await focused(), "BODY");
  });

  await t.test("a real Tab key can focus Following immediately after automation", async () => {
    await restart();
    await closed();
    await x('document.querySelector("nav a:nth-child(8)").focus()');
    await press("\uE004");
    await delay(450);
    assert.equal(await focused(), "follow");
    await press("\uE015");
    await until(
      () => x('document.querySelector("[role=menuitemradio]")?.checkVisibility()'),
      "Manual menu opened",
    );
    assert.equal(
      await x('document.querySelector("[role=menu]").hasAttribute("data-nd-sort-menu")'),
      false,
    );
    await press("\uE00C");
    await closed();
    assert.equal(await focused(), "follow");
  });

  await t.test("an active post action, search input or composer keeps focus", async () => {
    for (const id of ["reply", "search", "composer"]) {
      await restart(`document.querySelector("main").insertAdjacentHTML("beforeend",'<div id="composer" contenteditable></div>');
        document.getElementById("${id}").focus();`);
      await delay(320);
      assert.equal(await focused(), id);
      assert.equal(await x("document.documentElement.dataset.opens"), "0");
    }
  });

  await t.test("a modal prevents Home clicks and the active feed stays identifiable", async () => {
    await restart(
      `document.body.insertAdjacentHTML("beforeend",'<div role="dialog" aria-modal="true">Settings</div>');`,
    );
    await delay(270);
    assert.equal(await x('document.querySelector("#for").ariaSelected'), "true");
    assert.equal(await x('document.querySelector("#for").checkVisibility()'), true);
    assert.equal(await x("document.documentElement.dataset.opens"), "0");
  });

  await t.test("a pending sort cannot override an editor opened during load", async () => {
    await restart(
      `document.querySelector("#follow").addEventListener("keydown",()=>document.querySelector("#search").focus(),{once:true});`,
    );
    await delay(400);
    assert.equal(await x("document.documentElement.dataset.order"), undefined);
    assert.equal(await focused(), "search");
  });

  await t.test("real input takes over a delayed sort menu", async () => {
    await restart(slowMenu);
    await pending();
    await press("\uE004");
    await x(`const option = document.createElement("button");
      option.role = "menuitemradio";
      option.textContent = "Recent";
      option.onclick = () => document.documentElement.dataset.wrong = "clicked";
      document.querySelector("[role=menu]").append(option);`);
    await delay(100);
    assert.equal(await x("document.documentElement.dataset.wrong"), undefined);
    assert.equal(await x('document.querySelector("[data-nd-sort-menu]")===null'), true);
  });

  await t.test(
    "replacing just the Following button during loading still selects Recent once",
    async () => {
      await restart(`document.querySelector("#follow").addEventListener("click",event=>{
      setTimeout(()=>event.target.replaceWith(event.target.cloneNode(true)),25)
    });`);
      await closed();
      assert.equal(await x("document.documentElement.dataset.order"), "Recent");
      assert.equal(await x("document.documentElement.dataset.opens"), "1");
    },
  );

  await t.test("switching the site off cancels an unhydrated sort menu", async () => {
    await restart(slowMenu);
    await pending();
    await panel('document.querySelector("#enabled").click()');
    await delay(300);
    assert.equal(await x('document.querySelector("[role=menu]")===null'), true);
    assert.equal(await x("document.documentElement.dataset.nd"), undefined);
  });
});
