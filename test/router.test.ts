import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { routes } from "../examples/demo/src/routes.js";
import { matchRoute } from "../src/runtime/router.js";

describe("router", () => {
  it("matches static paths and params", () => {
    assert.equal(matchRoute("/", routes)?.route.path, "/");
    assert.equal(matchRoute("/about/", routes)?.route.path, "/about");
    assert.deepEqual(matchRoute("/items/2", routes)?.params, { id: "2" });
    assert.equal(matchRoute("/missing", routes), null);
  });
});
